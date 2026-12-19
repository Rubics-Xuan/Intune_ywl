# InTune 现场承接 H5（无主理人自助版）

零外部 npm 依赖，Node.js 18+ 直接运行。适用于小程序尚未过审时，在门店桌面放二维码，用户用微信内置浏览器或 Safari 打开即可签到领同频码、看 15 秒导览、玩真人九宫格并由店员 PIN 码核销饮品。

## 启动

```bash
INTUNE_EVENT=off26 INTUNE_STAFF_PIN=8866 INTUNE_ADMIN_PIN=9527 HOST=0.0.0.0 PORT=8080 node web-onsite/server.js
```

- 首次启动自动载入 12.25 餐吧场 16 人演示名单（演示登录：化名 `阿禾`，手机尾号 `1025`；`Leo` / `1001` 等）。
- 数据持久化在 `web-onsite/data/<eventId>.json`（含用户数据，已在 `.gitignore` 排除，勿提交真实名单）。
- 正式部署到云服务器 / 云托管后，绑定已备案域名 + HTTPS，生成 `https://你的域名/` 二维码打印放在门店桌面。

## 导入真实报名名单（金数据 / 活动行导出后整理）

```bash
curl -X POST http://127.0.0.1:8080/api/import \
  -H 'Content-Type: application/json' \
  -d '{"adminPin":"9527","replace":true,"guests":[
    {"name":"阿禾","phoneTail":"1025","industry":"科技","school":"清华","home":"四川","mbti":"INFP","sign":"射手","pace":"direct","energy":"go","topics":["摄影"],"bio":"周五能说走就走的直球选手"}
  ]}'
```

导入后自动分配编号、桌号与唯一的 4 位同频码；用户凭「姓名/化名 + 手机号后 4 位」即可入场。

## 店员核销

用户在「到店礼 / Bingo 礼 / Plus 大奖」页出示兑换码，店员在用户手机上输入 `INTUNE_STAFF_PIN`（默认 `8866`，上线请修改）即完成单次核销，防重复领取。
