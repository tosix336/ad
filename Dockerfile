# GZCTF 动态容器题目镜像
# 基础镜像：Node.js 20 (Alpine)，无第三方依赖
FROM node:20-alpine

LABEL description="勇者奶蛙传：魔王密令 - GZCTF dynamic-flag web challenge"

WORKDIR /app

# 复制服务端与前端资源（flag.txt 也被复制，但运行时以 GZCTF_FLAG 注入为准）
COPY server.js package.json ./
COPY public ./public
COPY flag.txt ./flag.txt
COPY docker-entrypoint.sh /docker-entrypoint.sh

RUN chmod +x /docker-entrypoint.sh

# GZCTF 容器内部统一监听 80
ENV PORT=80
EXPOSE 80

ENTRYPOINT ["/docker-entrypoint.sh"]
