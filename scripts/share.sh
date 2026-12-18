#!/bin/bash
# Starts the production app and a temporary Cloudflare link. Ctrl + C stops both.
cd "$(dirname "$0")/.." || exit 1
PORT=${PORT:-3100}
LOG=$(mktemp)

command -v cloudflared >/dev/null || { echo "Cloudflare's tool is missing. Run: brew install cloudflared"; exit 1; }
if lsof -tiTCP:$PORT -sTCP:LISTEN >/dev/null; then
  echo "The app is already being shared in another window. Press Ctrl + C there first."
  echo "If you can't find that window, run: kill \$(lsof -tiTCP:$PORT -sTCP:LISTEN)"
  exit 1
fi

cleanup() { trap - EXIT INT TERM; kill $APP $TUNNEL 2>/dev/null; rm -f "$LOG"; echo; echo "Stopped. The link no longer works."; exit; }
trap cleanup EXIT INT TERM
caffeinate -i -w $$ &  # keep the Mac awake while this script runs

echo "1/3 Preparing the app..."
npm run build >"$LOG" 2>&1 || { tail -30 "$LOG"; echo "The build failed. See the message above."; exit 1; }

echo "2/3 Creating your link..."
cloudflared tunnel --no-autoupdate --url http://127.0.0.1:$PORT >"$LOG" 2>&1 &
TUNNEL=$!
for _ in $(seq 30); do
  URL=$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$LOG" | grep -v '//api\.' | head -1)
  [ -n "$URL" ] && break
  sleep 1
done
[ -n "$URL" ] || { tail -5 "$LOG"; echo "Cloudflare did not give a link. Check your internet and try again."; exit 1; }

echo "3/3 Waiting for Cloudflare to publish the link. Usually a few minutes, sometimes much longer."
APP_URL=$URL TRUST_PROXY=true ./node_modules/.bin/next start -H 127.0.0.1 -p $PORT >/dev/null &
APP=$!
# Ask the official name server, which never caches. Asking a normal DNS server too early makes it remember "not found".
HOST=${URL#https://}
NS=$(dig +short NS trycloudflare.com | head -1)
START=$(date +%s)
SHOWN=0
while true; do
  IP=$(dig +short "$HOST" "@$NS" 2>/dev/null | grep -E '^[0-9.]+$' | head -1)
  # Check the whole route: Cloudflare, the tunnel and the app.
  [ -n "$IP" ] && [ "$(curl -s -o /dev/null -m 10 -w '%{http_code}' --resolve "$HOST:443:$IP" "$URL/")" = 200 ] && break
  kill -0 $APP 2>/dev/null && kill -0 $TUNNEL 2>/dev/null || { echo "The app or the tunnel stopped. Run the command again."; exit 1; }
  MINS=$(( ($(date +%s) - START) / 60 ))
  if [ $MINS -gt $SHOWN ]; then
    SHOWN=$MINS
    echo "    Still waiting ($MINS min). The link will appear here when it works."
    [ $MINS -eq 15 ] && echo "    This is unusually slow. You can press Ctrl + C and run the command again for a new link."
  fi
  sleep 3
done

echo
echo "  Ready! Your link:  $URL"
echo
echo "Keep this window open. Press Ctrl + C to stop sharing."
while kill -0 $APP 2>/dev/null && kill -0 $TUNNEL 2>/dev/null; do sleep 2; done
echo "The app or the link stopped unexpectedly. Run the command again."
