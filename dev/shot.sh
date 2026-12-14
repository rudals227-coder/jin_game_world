#!/bin/sh
# 사용법: dev/shot.sh "<query>" <out.png> [w] [h] [ms]
# 헤드리스 Chrome으로 dev/jungle.html?<query> 를 캡처.
Q="$1"; OUT="$2"; W="${3:-1180}"; H="${4:-820}"; MS="${5:-5000}"
"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu-sandbox \
  --use-angle=swiftshader --enable-unsafe-swiftshader --hide-scrollbars \
  --window-size="$W,$H" --virtual-time-budget="$MS" \
  --screenshot="$OUT" "http://localhost:5199/dev/jungle.html?$Q" 2>/dev/null
