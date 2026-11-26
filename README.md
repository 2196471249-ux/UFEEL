# UFEEL

UFEEL 是一个以水面交互为主界面的书写和情绪陪伴应用。页面用 Vite、React 和 TypeScript 构建，模型请求由 Cloudflare Pages Functions 转发。

## 本地运行

使用 Node.js 22.12 或更高的 22.x 版本，或 Node.js 24 及以上版本。

```sh
npm ci
npm run dev
```

Vite 开发服务器默认以演示模式运行，可以直接体验对话。要在本机运行 Pages Function，复制 `.dev.vars.example` 为 `.dev.vars`，填入测试密钥，再运行：

```sh
npm run dev:edge
```

`npm run typecheck` 检查 TypeScript。 `npm run build` 同时运行类型检查和生产构建，构建产物在 `dist/`。

## Cloudflare Pages

1. 从 **Workers & Pages** 新建 Pages 项目，连接 UFEEL 的 GitHub 仓库，生产分支设为 `main`。
2. 构建命令填 `npm run build`，产物目录填 `dist`。发布时 Pages 会一并编译仓库根目录的 `functions/`。
3. 在 Pages 的 **Settings → Variables and Secrets** 添加加密的 `MODEL_API_KEY`。默认使用 DeepSeek 的 `deepseek-flash`。如需切换兼容的供应商，可在同一处设置 `MODEL_BASE_URL` 和 `MODEL_NAME`。基础 URL 必须使用 HTTPS，填到版本路径为止，应用会补上 `/chat/completions`。预览和生产环境可以分别配置。
4. 将 Pages Functions 的兼容日期设置为 2026-11-17 或更新，以便上游流在浏览器断开时尽早取消。部署后在设置里点「检查连接配置」，再用非敏感文本确认上游能正常回复。这个检查只确认服务端配置存在。
5. 用目标网络分别测试主页和模型调用。如果要公开使用项目承担费用的接口，在部署前给 `/api/chat` 配置访问控制或限流，并覆盖所有对外开放的域名。服务端限制单次请求体积、输出长度和超时。注册是浏览器本地档案，无法作为服务器端的计费身份。

API Key 仅在 Pages Function 的运行时读取。浏览器请求同域 `/api/chat`，聊天回复使用流式响应。情绪分析、手账和附件标题也通过同一接口。公开演示可以先限制访问范围。

## 项目结构

| 目录 | 内容 |
| --- | --- |
| `src/ui/` | React 页面、对话框和设置组件 |
| `src/styles/` | 按功能组织的样式 |
| `src/experience/` | 对话队列、记录、人格、回顾、手账、Canvas 动画等功能模块。入口在 `start.ts` |
| `src/storage/` | 浏览器存储、本地账号和旧数据兼容 |
| `src/model-client.ts` | 浏览器端模型请求 |
| `functions/api/chat.ts` | Pages 模型网关 |
| `public/assets/` | 页面图片资源 |

现有交互按功能拆为 ES 模块。原有 Canvas 绘制和部分面板仍在 JavaScript 中，由 React 挂载后启动。修改业务时优先改对应模块，抽出来的纯逻辑可以逐步迁到 TypeScript。

聊天记录、记忆、手账和本地档案按浏览器与网站来源保存。升级同一来源时会继续读取既有的 `ufeel.*` 数据，并清理旧模型配置里的 Key、地址和模型名。换域名或从旧离线 HTML 转到网页时，浏览器不会自动搬运数据。人工客服和预约区域目前提供本机备忘。

旧版 `公开版.html` 可从迁移前的 Git 提交中查看。新版开发入口为 `npm run dev`。
