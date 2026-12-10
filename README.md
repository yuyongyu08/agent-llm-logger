# agent-llm-logger

一个 LLM API 日志记录代理，本地监听 HTTP 服务，将请求转发到 DeepSeek API，并同时把请求与响应内容记录到日志文件中，方便观察 Cline 等 AI 编码代理与 LLM 之间的完整交互过程。

## 起源

本工程 fork from [MarkTechStation/VideoCode - MCP终极指南-番外篇](https://github.com/MarkTechStation/VideoCode/tree/main/MCP%E7%BB%88%E6%9E%81%E6%8C%87%E5%8D%97-%E7%95%AA%E5%A4%96%E7%AF%87)，是原 Python 版本（`llm_logger.py`）的 **TypeScript 版本**。

## 工作原理

```
Cline ──HTTP POST──> 本地代理 (localhost:8000) ──HTTPS POST──> DeepSeek API
                        │
                        └──> 记录请求/响应到 llm.log
```

- 本地服务监听 `0.0.0.0:8000`，路径为 `POST /chat/completions`
- 将请求原样转发到 `https://api.deepseek.com/chat/completions`，并透传 `Authorization` 头
- 以流式（SSE）方式原样转发上游响应，保持帧结构完整
- 日志同时写入 `llm.log` 文件（启动时清空）并输出到控制台

## 使用方式

### 1. 构建

```bash
npm install
npm run build
```

### 2. 启动

```bash
npm start
```

启动成功后控制台会输出：

```
LLM API Logger listening on http://0.0.0.0:8000
```

### 3. Cline 配置

在 Cline 的 API 设置中按以下方式配置：

| 配置项 | 值 |
| --- | --- |
| API Provider | OpenAI Compatible |
| Base URL | `http://localhost:8000/` |
| API Key | DeepSeek 注册的 api-key |
| Model ID | `deepseek-flash` |

### 4. 在 Cline 中发送消息

配置完成后，在 Cline 中正常发送消息，请求会经由本地代理转发到 DeepSeek。

### 5. 观察日志

查看当前工程目录下的日志文件 `llm.log` 内容，即可看到完整的请求与响应交互记录：

```bash
tail -f llm.log
```

## 项目结构

```
.
├── src/
│   ├── llm_logger.ts        # 主程序：代理 + 日志记录
│   └── system_prompt_en.md  # 系统提示词
├── llm.log                  # 日志文件（运行时生成）
├── package.json
└── tsconfig.json
```

## 脚本说明

| 命令 | 说明 |
| --- | --- |
| `npm run build` | 使用 tsc 编译 TypeScript 到 `dist/` |
| `npm start` | 运行编译后的 `dist/llm_logger.js` |
| `npm run dev` | 使用 ts-node 直接运行源码（开发模式） |