# 构建上下文为 InTune-WeChat/：
#   docker build -f web-onsite/Dockerfile -t intune-onsite .
# 零外部 npm 依赖，无需 npm install 即可启动。
FROM node:20-alpine

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    INTUNE_SEED_DEMO=0 \
    INTUNE_DATA=/data/onsite.json

WORKDIR /app

COPY miniapps/cloudfunctions/intuneLive/config.js miniapps/cloudfunctions/intuneLive/service.js miniapps/cloudfunctions/intuneLive/pay.js ./miniapps/cloudfunctions/intuneLive/
COPY miniapps/wechat-native/assets/ ./miniapps/wechat-native/assets/
COPY miniapps/wechat-native/data/ ./miniapps/wechat-native/data/
COPY web-onsite/server.js web-onsite/store.js web-onsite/badges.js web-onsite/qr.js web-onsite/README.md ./web-onsite/
COPY web-onsite/public/ ./web-onsite/public/

RUN mkdir -p /data && chown -R node:node /data

USER node
WORKDIR /app/web-onsite
VOLUME ["/data"]
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
