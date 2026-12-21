# InTune（intune 同频）项目交接 · 2026-12-21（v0.4.2 交接版）

> 本说明对应分支 `kimi/afterhours-iteration`（基于团队 `main` `c5ef3f4` 持续迭代）。新电脑或新 Agent 开工前，请先阅读根目录 [AGENTS.md](AGENTS.md) 并执行 `git log -5 --oneline` 核对最新提交。

## 1. 当前产品主线（只保留 3 条 User Journey）

界面已全面精简，砍掉旧滑卡广场、VIP 会员卡、悬浮助手、推荐卡片与演示杂物。底部 Tab 为 **活动 / 消息 / 我的**。

1. **活动前｜选场 → 报名 → 人工审核 → 微信支付**
   - 选场首页（`pages/register/index` `step=-1`）：定稿 Logo + `HUMAN MODE OFF/ON` 开关 + 平铺双场次卡。
   - 活动详情（`pages/event/index`）：平铺玩法介绍，底部只保留当前阶段唯一主按钮。
   - 3 步报名表：
     - 第 1 步：5 道场景问答（恋爱/交友分流 + 动态追问，自动生成签名与标签）→ 昵称、一句话标签（选填）。
     - 第 2 步：平铺表单。性别 / 想认识谁、**生日（日期选择器，自动带出星座）**、**毕业院校（必填）**、职业、兴趣、**想找人一起（快捷点选 + 自填 customWant）** 必填；家乡、MBTI、星座、社交主页（小红书/LinkedIn/脉脉白名单）选填。
     - 第 3 步：上传本人真人照片（**已去掉示例照片**）、可见范围（认识后可见 / 本场可见）、满 18 岁与审核授权。
   - 默认先审后付（`INTUNE_ALLOW_DIRECT` 未开时，人工审核通过 `approved` 后才可下单支付）。

2. **活动中｜到店签到领同频码 → 全屏 Bingo 九宫格 → 店员核销**
   - **12.25 餐吧场（`off26`）**：三里屯，18:00–21:00，**16 人**，¥149。到店礼=第一杯指定饮品（可选无酒精）；任意连线=第二杯；九格全满=下次双人同行券。
   - **12.26 茶馆场（`tea26`）**：什刹海，15:00–18:00，**12 人**，¥199。到店礼=当季茶点；任意连线=随行茶包；九格全满=Plus 茶礼。
   - **无主理人**：到店扫码签到发 4 位同频码，首次进入弹 3 页手动「下一页」指南（右上角常驻 `? 指南`）。
   - 现场页（`pages/world/index` + `onsite.wxml`）全屏只留：我的化名/桌号/同频码、3×3 Bingo 九宫格（含场景题：直球选手/慢热观察/说走就走/微醺即停/独立摇滚等）、3 个奖品按钮。
   - 点格子 → 搜人或点小头像 → **底部吸底输入对方 4 位同频码** → 系统校验题目匹配后点亮并解锁对方签名。**换码成功即自动建立会话**（`viaCode: true`）。

3. **活动后｜消息页直接接着聊**
   - 消息页（`pages/chats/index`）合并为单一列表：「新认识的朋友」（标注一起点亮了哪一格，点「打个招呼」自动带破冰草稿）+「聊天」。
   - 云端模式下，`data/liveFloor.js` 会把票根、点亮记录和同场公开名片缓存到本地（`s.liveContacts`），散场后正常显示「已散场」与当晚认识的人。

## 2. 定稿视觉规范（2026-12-21 已全量 Merge）

- **Logo**：定稿圆体小写 `intune`（`assets/logo-wine.png` 酒红字 / `assets/logo-cream.png` 奶油字），不再用旧衬线大写 `InTune`。
- **色板**：
  - 酒红 Wine `#712F38`（主按钮、强调色、Tab 选中、Bingo 徽章）
  - 奶油 Cream `#FBF5EA` / `#FFF6E2`（页面底色、卡片）
  - 暖桃粉 Peach `#F4D7C7`（HUMAN MODE ON、同频码胶囊、点亮格）
  - 冷灰蓝 Steel `#DCE5EC` / `#0C2340`（仅用于 HUMAN MODE OFF 对比态）
  - 暖墨色 Ink `#2A1B1D`
- **核心视觉**：`HUMAN MODE OFF → ON`（工作态 → 人间态），餐吧场主视觉为手绘插画 `assets/human-on.jpg`。

## 3. 文案铁律（CEO 明确要求）

文字极度克制、高级、说人话，一屏一个主动作。**严禁出现**：「下班后的三小时留给同频的人」「40秒创建名片」「切回人类」「先花40秒聊聊你」「彩蛋 / 背书」「返回上一步手写」「15秒看懂今晚怎么玩」「incho」等内部黑话或解释性废话。按钮统一用「进入 / 下一步 / 返回 / 提交报名」。

## 4. 工程地图与上线配置

相对仓库根目录：
- **小程序前端**：`InTune-WeChat/miniapps/wechat-native/`（AppID `wxfdec2a64057c1ba7`）。
  - 场次与文案：`data/launch.js`；题库：`data/quiz.js`；本地九宫格：`data/floor.js` + `pages/world/onsite.js`；云端同步：`data/cloudLive.js` + `data/liveFloor.js`。
- **云函数**：`InTune-WeChat/miniapps/cloudfunctions/`
  - `intuneSignup`：报名审核查询与处理（`INTUNE_REVIEWERS`）。
  - `intuneLive`：档案保存（含 `msgSecCheck`）、V3 JSAPI 下单、`payNotify`、`refundNotify`（未签到自动作废释放名额，已签到转 `manualReview`）、外部名单导入 `seedRoster`/`claimTicket`、动态九宫格 `buildRules`、输码校验 `verifyCell`、PIN 核销 `redeemGift`。
- **现场 H5 兜底**：`InTune-WeChat/web-onsite/`（零依赖 Node 服务，`/badges?adminPin=xxx` A4 名牌打印与扫码直达，含 `Dockerfile`）。
- **详细配置清单**：见 `InTune-WeChat/docs/微信云开发联调.md` 与飞书知识库第 11 篇第 8 节（云环境 ID `data/cloudEnv.js`、商户号证书/APIv3 密钥、支付与退款回调地址、店员 PIN）。
- **飞书知识库主文档**：`https://moonshot.feishu.cn/docx/VGM5dNxJWoYSnxxRS2ic7NebnPK`（1–15 篇，含审核 SOP、视觉规范与每日内容工作流）。

## 5. 验证、体积与真机避坑（必须遵守）

1. **全量回归与体积**：在 `InTune-WeChat/` 下运行：
   ```bash
   node qa/full-loop-check.cjs   # 23 组端到端回归（小程序 + 云支付/退款 + 现场 H5）必须全过
   node qa/wechat-size.cjs       # 小程序源码预算 ≤ 1740 KiB（当前约 1726 KiB）
   git diff --check
   ```
2. **WXML 模板作用域**：`<template is="...">` **必须显式传 `data="{{...}}"`**，否则新版渲染引擎视图层拿到空对象，会出现 `0NaN` 与空白选项（已有 `qa/wechat-ux-polish.cjs` 守卫）。避免在 `wx:for` 内使用 `obj[dynamicKey]` 动态下标。
3. **视图模型刷新**：现场页修改选人（如 `choosePal`）必须调用 `this.render(store.snapshot(), {...})` 重算 `pal` 等派生视图数据，不能只 `this.setData({palId})`，否则输码栏不显示。
4. **微信 CLI 上传与预览**（需先开启开发者工具「设置 → 安全 → 服务端口」并登录）：
   ```bash
   CLI="/Applications/wechatwebdevtools.app/Contents/MacOS/cli"
   PROJ="$PWD/InTune-WeChat/miniapps/wechat-native"
   "$CLI" upload --project "$PROJ" -v "0.4.2" -d "版本说明" --lang zh
   "$CLI" preview --project "$PROJ" -f image -o /private/tmp/intune_preview.png --lang zh
   ```
   注意：macOS 下 `-o` 输出路径用 `/private/tmp/...`（不要用软链接 `/tmp`）；预览码约 25 分钟过期，长期给同事体验请在 mp.weixin.qq.com 将上传版本设为「体验版」并添加体验成员微信号。
