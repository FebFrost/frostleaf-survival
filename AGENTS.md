# 霜叶项目浏览器调度

- workspace「游戏-与Gemini协作」唯一负责人「浏览器统一调度与验收」。所有主对话、Agent、子 Agent、worktree 必须入队，包括临时脚本、截图、录屏、回放、外链预览和构建后验收。禁止绕行、换工具试跑、重复执行或自动恢复。
- 根目录运行 `python scripts/browser_queue.py add title --agent $env:CODEX_THREAD_ID --head`（PowerShell，仅已提交版本）。若无该变量，替换为实际发起对话或 Agent UUID。试作改用 `--draft <不可变快照的小写SHA256>`。任务可选 first-night、stairs、works、title，或 temporary、recording、replay、preview、failure 加 `--case <数字工单号>`。
- 入队后通知此对话（获准时用 Codex `send_message_to_thread`，hostId `local`，threadId `01a2b85b-f0a5-73e2-ac1b-f4431d994446`），附 ID、版本、发起方、目的、验收条件，等待回执。无法通知则保留队列并报告委托方。禁传凭据、任意地址、命令或个人配置。
- `python scripts/browser_queue.py list` 查进度，同入口 `show 1` 查详情，`cancel 1 --agent $env:CODEX_THREAD_ID` 撤回自己的待办。Git 公共目录持久化。FIFO、并发 1、零自动重试。仅负责人可在明确获准、隔离且可监测的非本机环境执行。同批可信任务串行复用一个实例，每项新建独立 BrowserContext。无合适远端就留队。异常、中断、4625/4740、账户状态不明或监测失效立即停批报告，禁止自行恢复。
- 本机浏览器当前暂停，用户明确解除前持续有效。解除后仍须统一排队，不得自动启动。暂停期间严禁本机启动或连接任何浏览器，包括内置、Playwright 驱动、Chrome/Edge、无头及 headless_shell。禁用系统个人配置及 `scripts/check_white_line_art.py` 的浏览器路径。浏览器验收暂停期间先检查命令链，可用离线静态检查、纯构建、无浏览器单测、模拟和已有产物复核替代。其他无需浏览器的项目开发照常进行。详见 [队列说明](scripts/browser_queue.md)。
- 继承上级独立输入与前台限制。Windows GUI 先检查 AgentMouse 独立指针，仅操作已显示、未最小化的明确后台窗口，冲突或捕获失败立即停止。未经明确同意不得共享输入、还原或激活窗口。

## 开发页手动更新

游戏和所有新页面统一沿用仓库 Vite 的[手动更新提示](scripts/preview.md)。资源变动时只提示「有资源更新」，由用户先保存进度，再自行刷新。禁止引入自动重载、重连后刷新或强制刷新用户标签页。本规则不授予额外的浏览器或服务操作权限。
