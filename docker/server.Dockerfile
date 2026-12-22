# The mvp-portal MCP server. It talks to the agent over stdin/stdout and signs in through the
# browser container (MVP_BROWSER_CDP_URL). It holds no data: the session lives in the /data volume.
FROM node:22-alpine
WORKDIR /app
COPY servers/ ./servers/
RUN addgroup -S mvp && adduser -S -G mvp mvp && mkdir -p /data/exports && chown -R mvp:mvp /data
USER mvp
ENV MVP_CONFIG_DIR=/data
VOLUME /data
ENTRYPOINT ["node", "/app/servers/mvp-portal-server.mjs"]
