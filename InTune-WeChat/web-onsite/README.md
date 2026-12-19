# InTune 现场承接 H5（无主理人自助版）

零外部 npm 依赖，Node.js 18+ 直接运行。适用于小程序尚未过审时，在门店桌面放二维码，用户用微信内置浏览器或 Safari 打开即可签到领同频码、看 3 页手动现场指南、玩真人九宫格并由店员 PIN 码核销饮品。

## 启动

```bash
INTUNE_EVENT=off26 INTUNE_STAFF_PIN=8866 INTUNE_ADMIN_PIN=9527 HOST=0.0.0.0 PORT=8080 node web-onsite/server.js
```

- 本地调试默认自动载入 12.25 餐吧场 16 人演示名单（演示登录：化名 `阿禾`，手机尾号 `1025`；`Leo` / `1001` 等）。正式环境请设置 `INTUNE_SEED_DEMO=0` 并导入真实名单。
- 数据持久化在 `web-onsite/data/<eventId>.json`（含用户数据，已在 `.gitignore` 与 `.dockerignore` 排除，勿提交或打入镜像）。
- 正式部署到云服务器 / 云托管后，绑定已备案域名 + HTTPS，配置 `INTUNE_PUBLIC_URL=https://你的域名`，生成 `https://你的域名/` 二维码打印放在门店桌面。

## Docker 部署（node:20-alpine，零 npm install）

在 `InTune-WeChat/` 目录执行构建（Dockerfile 显式白名单复制运行所需文件，不会打入 `web-onsite/data/`）：

```bash
docker build -f web-onsite/Dockerfile -t intune-onsite .
docker run -d --name intune-onsite \
  -p 8080:8080 \
  -v intune-onsite-data:/data \
  -e INTUNE_EVENT=off26 \
  -e INTUNE_STAFF_PIN=8866 \
  -e INTUNE_ADMIN_PIN=9527 \
  -e INTUNE_PUBLIC_URL=https://your-domain.example.com \
  intune-onsite
```

## 环境变量

### 现场 H5（`web-onsite/server.js`）

| 变量 | 默认值 | 说明 |
|---|---|---|
| `HOST` | `127.0.0.1` | 监听地址；容器或对外服务设为 `0.0.0.0` |
| `PORT` | `8080` | 监听端口 |
| `INTUNE_EVENT` | `off26` | 场次 ID（`off26` 餐吧 / `tea26` 茶馆） |
| `INTUNE_STAFF_PIN` | `8866` | 吧台 4 位饮品核销码，上线必须修改 |
| `INTUNE_ADMIN_PIN` | 回退为 `INTUNE_STAFF_PIN` | 管理端口令，用于 `/api/import`、`/api/export`、`/badges`，建议与店员核销码分开设置 |
| `INTUNE_DATA` | `web-onsite/data/<eventId>.json` | 名单与签到进度持久化文件路径（容器内默认 `/data/onsite.json`） |
| `INTUNE_SEED_DEMO` | `1` | 空库时是否载入演示名单；正式环境设为 `0` |
| `INTUNE_PUBLIC_URL` | 按请求 `Host` / `X-Forwarded-Proto` 推断 | 对外 HTTPS 根地址，用于 `/badges` 名牌二维码生成，反向代理后建议显式配置 |

### 云端支付与退款（`miniapps/cloudfunctions/intuneLive/`）

| 变量 | 说明 |
|---|---|
| `TCB_ENV` / `SCF_NAMESPACE` | 微信云开发 / CloudBase 环境 ID（必填） |
| `WXPAY_APPID` | 小程序 AppID（默认 `wxfdec2a64057c1ba7`） |
| `WXPAY_MCHID` | 微信支付商户号（主体须与小程序一致） |
| `WXPAY_SERIAL` / `WXPAY_PRIVATE_KEY` | 商户 API 证书序列号与私钥 PEM（支持 `\n` 转义换行） |
| `WXPAY_APIV3_KEY` | 32 位 APIv3 密钥（用于 AES-256-GCM 回调解密） |
| `WXPAY_PLATFORM_CERT` | 微信支付平台证书 PEM（用于回调 RSA-SHA256 验签） |
| `WXPAY_NOTIFY_URL` | 支付结果回调地址，指向 `intuneLive` HTTP 触发器（商户平台同步配置） |
| `WXPAY_REFUND_NOTIFY_URL` | 退款结果回调地址，可复用同一 HTTP 触发器（云函数按 `event_type=REFUND.*` 或 `/refund` 路径自动分流到 `refundNotify`） |
| `INTUNE_STAFF` | 管理员 / 店员 OpenID，英文逗号分隔 |
| `INTUNE_STAFF_PIN` | 云端门店 4 位核销码 |
| `INTUNE_ALLOW_DIRECT` | 设为 `1` 时跳过人工审核直接下单；默认需审核通过 |

## 导入真实报名名单（金数据 / 活动行导出后整理）

```bash
curl -X POST http://127.0.0.1:8080/api/import \
  -H 'Content-Type: application/json' \
  -d '{"adminPin":"9527","replace":true,"guests":[
    {"name":"阿禾","phoneTail":"1025","industry":"科技","school":"清华","home":"四川","mbti":"INFP","sign":"射手","pace":"direct","energy":"go","topics":["摄影"],"bio":"周五能说走就走的直球选手"}
  ]}'
```

导入后自动分配编号、桌号与唯一的 4 位同频码；用户凭「姓名/化名 + 手机号后 4 位」即可入场。

## 门店名牌打印与个人直达页

浏览器打开（或店员收藏该管理链接）：

```
http://127.0.0.1:8080/badges?adminPin=9527
```

- A4 竖排每页 8 张名牌，含 `InTune 同频`、化名、桌号、4 位同频码、离线生成的直达二维码及个人专属链接 `/?t=<token>`。
- 店员或用户微信扫码打开 `/?t=<token>` 即自动签到并直达本人的真人九宫格页面，无需再输入手机尾号。
- 追加 `&arrived=1` 可只打印已到店签到的名牌；口令错误返回 `403`。

## 店员核销

用户在「到店礼 / Bingo 礼 / Plus 大奖」页出示兑换码，店员在用户手机上输入 `INTUNE_STAFF_PIN`（默认 `8866`，上线请修改）即完成单次核销，防重复领取。

## 云端退款闭环（`refundNotify`）

1. 在微信支付商户平台（或退款 API 携带 `notify_url=WXPAY_REFUND_NOTIFY_URL`）发起全额退款。
2. `intuneLive` 收到退款回调后完成微信支付 V3 验签与 AES-256-GCM 解密，校验 `refund_status === 'SUCCESS'`、`out_refund_no`、商户号及退款金额与订单金额一致。
3. **未到店签到**：幂等将 `intune_orders` 置为 `refunded`，对应 `intune_tickets` 置为 `refunded`、清空同频码与可兑换权益（`code`、`cells`、`solved`、`used`），并释放场次名额（`createOrder` 仅统计未退款票据）。
4. **已到店签到**：拒绝自动作废票据与释放名额，订单置为 `refunded` 并打标 `manualReview: true`，返回 `{ ok: true, manualReview: true, reason: 'CHECKED_IN' }`（HTTP 200 确认收到回调，避免微信重复推送），由店员线下核实处理。
5. 重复回调直接返回 `{ ok: true, idempotent: true }`；金额不符、缺 `out_refund_no` 或验签失败返回 HTTP 400。
