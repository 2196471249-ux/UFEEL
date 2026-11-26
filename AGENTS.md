# UFEEL

Vite + React + TypeScript 前端，部署目标是 Cloudflare Pages。

- `src/ui/` 和 `src/styles/` 管页面与样式。交互、对话队列和 Canvas 在 `src/experience/`，从 `start.ts` 启动，复用现有生命周期。
- `src/storage/` 管浏览器数据。本地账号用于数据分区，修改存储时兼容已有的 `ufeel.*` 键和记录格式。
- 模型调用统一走同域 `/api/chat`。生产 `MODEL_API_KEY` 只在 Pages Function 的运行时读取，本地用 Git 忽略的 `.dev.vars`。被发送前检查拦下的内容仅留在本地。
- `npm ci` 安装依赖，`npm run dev` 本地开发时默认开启演示模式，`npm run dev:edge` 运行本地 Pages Function。改代码后运行 `npm run build`。改布局时检查桌面和手机尺寸。

部署配置见 `README.md`。
