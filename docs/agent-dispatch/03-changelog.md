<a id="changelog"></a>

# 版本记录（Changelog）

<a id="local-version"></a>

## 当前项目采用了哪一版？

每个项目只用一个本地文件 `agent-dispatch.version`，只写一行实际采用的规范版号，例如 `1.0.1`。不提交到仓库，也不用网页缓存、全局记录或记忆代替。

Git 项目把文件放在 `git rev-parse --git-common-dir` 输出的目录中，普通仓库通常是 `.git/agent-dispatch.version`。非 Git 项目放在该项目的本地工作目录。

每次先读记录，再核对页面。打开文章不等于已采用。逐项核对并应用后，才写回版号并读回确认。本地版号更高或无法确认线上版号时，保留原记录，说明原因，不降级、不报一致。

<a id="v1-0-0"></a>

## 1.0.0 · 2026-12-28

首次使用从这里开始。站点版本 `120a41e` 已有[六步流程](01-general.md#general)和[派工提示词](01-general.md#template)，要求总 Agent [每完成一步主动向用户汇报](01-general.md#progress)。当时还没有统一的对话标题格式。

<a id="v1-0-1"></a>

## 1.0.1 · 2026-12-29

**新增版本核对。** 按[本地记录](#local-version)判断要补读哪些变更。[启动提示词](01-general.md#start)也加入了这一步。

**明确对话归属和命名。** 在[任务所属项目](01-general.md#project)按职责[查找并复用在用对话](01-general.md#owners)。核对[标题格式和状态后缀](01-general.md#naming)，标题中的 3.1 是项目迭代目标，1.0.1 是本指南的规范版号。

**复核进度汇报。** 每次写明百分比、已完成任务数/预计总任务数和当前步骤，进度条可选。对照[汇报示例](01-general.md#progress)和[汇报时点](01-general.md#reports)检查。
