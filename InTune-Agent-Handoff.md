# InTune 微信小程序交接 · 2026-12-18

本说明对应团队 main 的 4b16f81（v0.2.0）。请先看最新提交和用户本次任务。下文记录已有决策和待办，待办不代表本次要全部实现。

## 开工前

先按 [协作规则](AGENTS.md) 同步团队仓库。运行 `git log -3 --oneline` 查看近期变化，确认本次要改的页面或模块。并行开发时先约定各自负责的文件和接口。

## 产品与交互

- 定位是线下 Dating，语气轻松克制，保留遇见新人的暗示。首页让用户选具体场次，封面进详情，主按钮随报名状态变化。沿用 Tone UI 方向，短文案、少入口、一屏一个主动作，统一按钮和层级。逐屏修改并在微信开发者工具编译看效果。
- 酒吧场已选方案 B。选固定场次 → 登录建名片 → 提交申请 → 人工审核通过 → 支付 19.9 元定金（1990 分）锁位 → 同场名片与入场码 → 互选后私聊。审核前不收款。饮品自选另付，支持无酒精，内测展示凭票 8 折，实际商户条款上线前确认。不要沿用旧版 299 元含酒或套用到汤泉场。
- 保留先逛逛、分场照片授权和隐私边界。活动邀请不泄露参与状态。未通过、候补和超时分别处理，不擅自把人转去另一场。

## 工程地图

先读 [开发说明](InTune-WeChat/README.md)、[酒吧场改版清单](InTune-WeChat/docs/今日讨论-酒吧场改版清单.md) 和 [验收清单](InTune-WeChat/docs/验收清单.md)。会议清单包含提案和已落实项，按最新代码核实。云端任务另读 [微信云开发联调](InTune-WeChat/docs/微信云开发联调.md)。下文工程路径相对 `InTune-WeChat/`。

- 普通编译导入 miniapps/wechat-native/。从 app.json 和 app.wxss 开始。pages/register 是启动首页及报名，pages/event 是详情，pages/world 是同场，pages/chats 和 pages/thread 是匹配与私聊，pages/me 是个人主页和行程。
- 查场次、订单和同场逻辑看 data/launch.js、data/booking.js、data/circle.js、data/store.js。付款弹层看 components/checkout。
- 普通版使用本地模拟，未接真实收款。云开发联调另导入 miniapps/，查看 cloudfunctions/intuneSignup 和 wechat-native/data/cloudSignup.js。交接时 cloudEnv.js 为空。服务端名额一致性、支付回调验签与幂等、退款、核销和真实聊天仍需逐项核实和接入。
- 在 InTune-WeChat/ 运行 node qa/wechat-check.cjs 和 git diff --check。涉及报名时再走未通过、支付失败重试、跨场隔离、互选后私聊。说明实际测试结果和未验证项。
- 微信开发版本 0.2.0 已上传。体验版是否已切换未确认。Git 推送、微信上传、切换体验版、正式发布是独立操作，按本次授权范围执行。
