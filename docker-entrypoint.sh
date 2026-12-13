#!/bin/sh
# GZCTF 动态 flag 入口脚本
# GZCTF 在容器启动时注入 GZCTF_FLAG；这里把它写入运行时文件供 Node 服务读取，
# 随后清空环境变量，避免选手在容器内通过 env / proc 直接读到 flag。
set -e

FLAG_CONTENT=""

if [ -n "$GZCTF_FLAG" ]; then
  FLAG_CONTENT="$GZCTF_FLAG"
elif [ -n "$DASFLAG" ]; then
  FLAG_CONTENT="$DASFLAG"
elif [ -n "$FLAG" ]; then
  FLAG_CONTENT="$FLAG"
fi

if [ -n "$FLAG_CONTENT" ]; then
  printf '%s\n' "$FLAG_CONTENT" > /app/.flag
  chmod 444 /app/.flag
  # 注入了动态 flag 时移除镜像内的静态 flag，避免留下固定答案
  rm -f /app/flag.txt
fi

# 清空环境变量，防止泄露
unset GZCTF_FLAG DASFLAG FLAG 2>/dev/null || true
export GZCTF_FLAG="" DASFLAG="" FLAG=""

# 前台启动服务，保持容器存活
exec node /app/server.js
