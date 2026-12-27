# 浏览器队列使用说明

当前仅开放离线登记与查询。没有远端实现、启动命令、定时器或重试机制。执行权限和通知方式见根目录 [AGENTS.md](../AGENTS.md)。

## 发起与撤回

在仓库根执行 PowerShell。下面是独立示例，按需选用。若没有 CODEX_THREAD_ID，请直接填写发起方真实 UUID。各 worktree 用自己的脚本，未带脚本的旧工作树须通过有脚本的同仓库工作树提交明确的快照摘要，避免误用后者 HEAD。

```powershell
python scripts/browser_queue.py add title --agent $env:CODEX_THREAD_ID --head
python scripts/browser_queue.py list
python scripts/browser_queue.py show 1
python scripts/browser_queue.py cancel 1 --agent $env:CODEX_THREAD_ID
```

- `--head` 仅指当前工作树 HEAD 提交，排除本地改动。省略版本时工作树有改动会拒绝。试作可绑定已保存、不可变、无凭据的完整待验收快照，无需提交。以下示例只计算已有文件的摘要，队列不保存文件或路径，不负责传输。快照由发起方保留。内容变化要重新计算。
- `first-night` 主线、`stairs` 两个楼梯场景、`works` 工坊、`title` 标题布局为固定测试。临时脚本、录屏、回放、预览、失败场景分别用 temporary、recording、replay、preview、failure，附同一需求共用的 1 至 999999999 数字编号。细节单独通知负责人。不要提交脚本、URL、口令或存档。

```powershell
$digest = (Get-FileHash -Algorithm SHA256 -LiteralPath .\snapshot.zip -ErrorAction Stop).Hash.ToLowerInvariant()
python scripts/browser_queue.py add preview --case 17 --draft $digest --agent $env:CODEX_THREAD_ID
```

通知模板为「任务 ID / revision / 发起方 UUID / 目的 / 验收条件」。通知须遵守消息权限，未获准时可向委托方交付回执代转。负责人空闲时仍保留任务。收到请求先查编号，回复状态及版本，未获授权或无合适远端保持 queued。仅 passed 表示该精确版本通过。答复所有未撤回订阅者，附编号、版本、批次、时间、结果与可用证据。

同类型、工单号、版本共用最新记录，包括已通过的结果。cancel 仅撤回该 UUID 的待办，最后一人撤回才取消。UUID 用于协作识别，同一系统账户下没有身份认证。取消、失败或中断后须人工确认另开新单，在相同 add 命令末尾追加 `--after 旧ID`，旧单保留。禁止自动追加。

## 调度与停止

SQLite 文件为 Git 公共目录内的 `frostleaf-browser.sqlite3`，仅同一仓库的 worktree 共享，不跨独立克隆。时间为 UTC。不要清库、手改状态或把队列加入版本控制。首次草稿的空 jobs 表可共存，若有旧任务则停止等待人工迁移。

- scripts/browser_batch.py 仅供负责人集成。dispatch(db, ids, version, provider) 要求逐项批准的连续队首 ID、同一版本及可信适配器。特殊任务没有执行器，禁止跳过。确认为不执行且与订阅者确认后，负责人可用 close_unsupported(db, number) 记录 unsupported-not-run，或由订阅者撤回。无远端不构成撤单理由。
- 领取先提交数据库事务，唯一 active 批次覆盖整个会话。异常保留锁并停批，硬中断可能保留 running。须先独立确认执行器与远端实例均已终止，经人工核查后由负责人调用 confirm_stopped(db, batch) 收结遗留状态。此操作不会执行任何任务。不得按超时解锁。再次调度需另获授权。
- 未来适配器必须仅在获准的隔离远端创建一次性实例。provider.session(version) 是上下文管理器，进入前核验授权、独立账户、监测与快照来源，退出时确认销毁。session.verified_revision 必须来自远端实际校验的完整快照 SHA-256 或干净部署的准确 Git 提交，不可照抄请求。session.run(kind) 同步调用远端 tests/browser_suites.py 的 run_suite(browser, kind)，仅在所有断言、隔离上下文关闭及监测均成功时返回 True。不得吞异常、自动重连或重试。远端须独立记录实例映像、进程与父进程 ID、起止时间及唯一尝试，异常或监测中断立即停止。当前未接入这些服务。
- 远端受信工作进程需将 tests 和 scripts 加入模块搜索路径，启用 Python 断言和 Pillow。浏览器、测试进程和 Vite 开发服务只能运行在获准的独立远端机内，共用该机的回环网络。固定源为 `http://127.0.0.1:5173`，Vite 必须使用已核验版本、DEV 模式且只监听此回环地址和端口。楼梯试炼要求 DEV 和回环主机名。禁止本机直接调用真实执行接口、启动服务、端口转发、代理到本机或自行提供 URL。禁止外部出站。端口不可用、版本或模式不符时停批，不得切换地址。每任务创建新上下文，楼梯和标题分场景再隔离。works 用同页 seed=4 准备，不读取个人存储。可由远端指定专用 FN_SHOTS 根目录，各任务生成独立子目录。
- 运行 `python -B tests/test_browser_queue.py -v` 仅做离线模拟，使用临时数据库和模拟对象。模拟成功不代表游戏验收通过。
