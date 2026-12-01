#!/bin/sh
# WorkBuddy 发布通道的生产启动脚本：单端口同时提供房间页面与 /api/pixel-me/*
# 密钥不写在命令行参数里，由随部署包提供的 .env 注入到进程环境。
set -eu
BASE="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"

if [ -f "$BASE/.env" ]; then
  set -a
  . "$BASE/.env"
  set +a
fi

# preview.py 要求数据库位于网站目录(room-whitebox)之外；这里放在部署包根目录。
: "${PIXEL_ME_DB_PATH:=$BASE/.pixel-me-data/wall.sqlite3}"
export PIXEL_ME_DB_PATH
mkdir -p "$(dirname "$PIXEL_ME_DB_PATH")"

if command -v python3 >/dev/null 2>&1; then
  PY=python3
else
  PY=python
fi

exec "$PY" "$BASE/room-whitebox/preview.py" \
  --production --host 0.0.0.0 --port "${PORT:-3000}" --no-browser
