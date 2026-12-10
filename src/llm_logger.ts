import http from "http";
import https from "https";
import fs from "fs";

/**
 * 日志记录器：将消息同时写入文件和控制台。
 * 与 Python 版 AppLogger 行为一致，启动时清空日志文件。
 */
class AppLogger {
  private logFile: string;

  constructor(logFile: string = "llm.log") {
    this.logFile = logFile;
    // 启动时清空日志文件
    fs.writeFileSync(this.logFile, "");
  }

  log(message: string): void {
    // 写入文件
    fs.appendFileSync(this.logFile, message + "\n");
    // 输出到控制台
    console.log(message);
  }
}

const logger = new AppLogger("llm.log");

const DEEPSEEK_BASE_URL = "https://api.deepseek.com";
const PORT = 8000;

/**
 * 读取请求体并解析为 JSON。
 */
function readBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      try {
        const bodyStr = Buffer.concat(chunks).toString("utf-8");
        resolve(JSON.parse(bodyStr));
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

/**
 * 将请求体转发到 DeepSeek，并以流式方式返回 SSE 响应，同时记录日志。
 */
function proxyToDeepSeek(
  body: Record<string, unknown>,
  authorization: string | undefined,
  res: http.ServerResponse,
): void {
  const payload = JSON.stringify(body);

  const options = {
    hostname: "api.deepseek.com",
    path: "/chat/completions",
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      "Content-Length": Buffer.byteLength(payload),
      ...(authorization ? { Authorization: authorization } : {}),
    },
  };

  const upstream = https.request(options, (upstreamRes) => {
    logger.log(`上游状态码：${upstreamRes.statusCode}`);

    // 记录上游响应头，便于排查
    logger.log(`上游响应头：${JSON.stringify(upstreamRes.headers)}`);

    res.writeHead(upstreamRes.statusCode ?? 200, {
      "Content-Type": upstreamRes.headers["content-type"] ?? "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });

    upstreamRes.on("data", (chunk: Buffer) => {
      // 原样转发原始字节流，保持 SSE 帧结构完整（含空行分隔符与 data: [DONE]）
      res.write(chunk);
      // 仅将内容记录到日志
      logger.log(chunk.toString("utf-8"));
    });

    upstreamRes.on("end", () => {
      res.end();
    });
  });

  upstream.on("error", (err) => {
    logger.log(`上游请求出错：${err.message}`);
    if (!res.headersSent) {
      res.writeHead(502, { "Content-Type": "application/json" });
    }
    res.end(JSON.stringify({ error: err.message }));
  });

  upstream.write(payload);
  upstream.end();
}

const server = http.createServer(async (req, res) => {
  if (req.method === "POST" && req.url === "/chat/completions") {
    try {
      const body = await readBody(req);
      logger.log(`模型请求：${JSON.stringify(body)}`);
      logger.log("模型返回：\n");

      const authorization = req.headers["authorization"];
      proxyToDeepSeek(body, authorization, res);
    } catch (err) {
      logger.log(`请求解析出错：${(err as Error).message}`);
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Invalid JSON body" }));
    }
  } else {
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not Found" }));
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`LLM API Logger listening on http://0.0.0.0:${PORT}`);
});