# InTune 微信小程序协作

开始前阅读 [项目交接](InTune-Agent-Handoff.md)，核对本次任务和最新提交。小程序源码在 [InTune-WeChat/miniapps/wechat-native](InTune-WeChat/miniapps/wechat-native/)。

## 同步与并行开发

1. 运行 `git status -sb`、`git remote -v` 和 `git branch -vv`。按 URL 确认团队仓库为 [Rubics-Xuan/Intune_ywl](https://github.com/Rubics-Xuan/Intune_ywl)。新克隆通常使用 `origin`，已有工作区可能使用 `intune-team`。仅向团队仓库推送，除非用户另有要求。
2. 修改前，在跟踪团队主分支且工作区干净的 `main` 上执行 `git pull --ff-only`。如果已有本地修改、分支分叉或正在任务分支上，先获取团队最新提交并检查差异，保护未提交的工作。
3. 多个 Agent 并行时各用独立克隆或工作树，从最新团队主分支创建各自的 `codex/任务名` 分支，协调文件范围，建议通过 PR 合并。

## 验证与提交

- 修改小程序后，在仓库根目录执行 `(cd InTune-WeChat && node qa/wechat-check.cjs)`。界面改动还需在微信开发者工具中编译并走查相关页面，说明未能验证的部分。
- 只暂存任务相关文件，检查 `git diff --cached` 和 `git diff --cached --check`。不要提交密钥、本机配置、真实用户资料或其他项目。
- 推送前再次获取团队最新提交并核对差异。如有冲突，保留双方改动，解决后重新测试。禁止强推或丢弃他人改动。推送后核对远端提交。
