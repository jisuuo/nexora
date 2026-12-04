#!/bin/sh
# Web 관문(Nginx) 동작 테스트. compose로 전체를 띄우고 호스트에서 curl로 확인한다 (ADR-0006, 0015).
#
# - 항목마다 PASS/FAIL(이유)을 출력한다. 하나가 FAIL이어도 멈추지 않고 14개를 모두 돌린 뒤
#   "N/14 PASS"를 출력한다. 하나라도 FAIL이면 종료 코드 1이다.
# - 9·10·13·14번은 app 컨테이너를 멈췄다 다시 켠다(Nginx는 건드리지 않는다). 끝나면 app은 켜져 있다.
#   13번은 멈춘 app 자리에 임시 컨테이너(nexora-test-echo)를 잠깐 세운다. 중간에 끊겨도 지우고 app을 켠다.
# - 끝나도 스택을 내리지 않는다. 브라우저로 http://localhost:8080 을 열어 볼 수 있다.
#   내리기: docker compose down   (-v 는 DB 데이터까지 지우므로 붙이지 않는다)
# - Docker와 curl만 있으면 된다.
#
# 사용법: ./scripts/test-web.sh
set -eu

ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT"

BASE=http://127.0.0.1:8080
TOTAL=14
PASS=0
FAIL=0
TMP=$(mktemp -d)
ECHO=nexora-test-echo                   # 13번이 app 자리에 잠깐 세우는 컨테이너. 받은 요청 헤더를 돌려준다
ECHO_IMAGE=nginx:1.29-alpine            # web 이미지의 바탕과 같은 태그(이미 받아져 있다)

# 끝날 때(중간에 끊겨도): echo 컨테이너를 지우고, 멈춘 채 남은 app을 켠다
cleanup() {
  docker rm -f "$ECHO" >/dev/null 2>&1 || true
  if [ -e "$TMP/app_stopped" ]; then docker compose start app >/dev/null 2>&1 || true; fi
  rm -rf "$TMP"
}
trap cleanup EXIT
trap 'exit 130' INT TERM                # 신호로 끊겨도 EXIT 트랩이 돌게 한다

# ---- 도우미 -----------------------------------------------------------------

# fetch <curl 인자...>: 헤더는 $TMP/h, 본문은 $TMP/b에 저장하고 상태 코드만 출력한다. 연결 실패면 000.
fetch() {
  : >"$TMP/h"
  : >"$TMP/b"
  curl -s -D "$TMP/h" -o "$TMP/b" -w '%{http_code}' --max-time 40 "$@" || true
}

# hdr <이름>: 마지막 fetch 응답의 헤더 값
hdr() {
  grep -i "^$1:" "$TMP/h" | tail -n 1 | sed 's/^[^:]*:[[:space:]]*//' | tr -d '\r'
}

# json_error <상태> <기대 상태> <기대 code>: Nginx가 만든 오류가 WAS 오류와 같은 JSON 모양인지(ADR-0015 결정 2)
# 맞으면 0, 아니면 이유를 출력하고 1.
json_error() {
  if [ "$1" != "$2" ]; then echo "상태 $1 (기대 $2)"; return 1; fi
  case $(hdr Content-Type) in
    application/json*) ;;
    *) echo "Content-Type이 JSON이 아님: '$(hdr Content-Type)'"; return 1 ;;
  esac
  if ! grep -q "\"code\":\"$3\"" "$TMP/b"; then echo "code가 $3 아님: $(cat "$TMP/b")"; return 1; fi
  if ! grep -q '"message":"[^"][^"]*"' "$TMP/b"; then echo "message가 비어 있음: $(cat "$TMP/b")"; return 1; fi
  if ! grep -q '"detail":null' "$TMP/b"; then echo "detail:null 없음: $(cat "$TMP/b")"; return 1; fi
  # 한글 메시지가 깨지지 않았는지: 올바른 UTF-8이어야 한다
  if ! iconv -f UTF-8 -t UTF-8 "$TMP/b" >/dev/null 2>&1; then echo "본문이 올바른 UTF-8이 아님"; return 1; fi
}

# start_app: 멈춘 app을 켜고 /api가 200이 될 때까지 기다린다(최대 120초). 실패하면 이유를 출력하고 1.
# app이 뜨는 데 수십 초 걸리므로, 그 사이 Nginx가 기억해 둔 app 주소(valid)도 모두 만료된다.
start_app() {
  docker compose start app >/dev/null 2>&1 || { echo "docker compose start app 실패"; return 1; }
  i=0
  code=000
  while [ "$i" -lt 60 ]; do
    code=$(fetch "$BASE/api/work-types")
    [ "$code" = 200 ] && break
    i=$((i + 1))
    sleep 2
  done
  [ "$code" = 200 ] || { echo "app을 켠 뒤 120초 안에 /api가 200이 되지 않음 (마지막 상태 $code)"; return 1; }
  rm -f "$TMP/app_stopped"
}

# ---- 테스트: 실패하면 이유를 출력하고 1을 돌려준다 -----------------------------

t1() {
  code=$(fetch "$BASE/")
  [ "$code" = 200 ] || { echo "상태 $code (기대 200)"; return 1; }
  grep -q 'id="root"' "$TMP/b" || { echo "본문에 화면 뼈대(id=\"root\")가 없음"; return 1; }
}

t2() {
  for path in / /index.html; do
    code=$(fetch "$BASE$path")
    [ "$code" = 200 ] || { echo "$path 상태 $code (기대 200)"; return 1; }
    case $(hdr Cache-Control) in
      *no-cache*) ;;
      *) echo "$path Cache-Control='$(hdr Cache-Control)' (no-cache 기대)"; return 1 ;;
    esac
  done
}

t3() {
  # index.html에서 해시가 붙은 실제 파일 경로를 뽑는다
  fetch "$BASE/" >/dev/null
  asset=$(sed -n 's/.*\(\/assets\/index-[A-Za-z0-9_-]*\.js\).*/\1/p' "$TMP/b" | head -n 1)
  [ -n "$asset" ] || { echo "index.html에서 /assets/index-*.js 경로를 찾지 못함"; return 1; }
  code=$(fetch "$BASE$asset")
  [ "$code" = 200 ] || { echo "$asset 상태 $code (기대 200)"; return 1; }
  cc=$(hdr Cache-Control)
  case $cc in
    *max-age=31536000*) ;;
    *) echo "Cache-Control='$cc' (max-age=31536000 기대)"; return 1 ;;
  esac
  case $cc in
    *immutable*) ;;
    *) echo "Cache-Control='$cc' (immutable 기대)"; return 1 ;;
  esac
  # 없는 파일은 index.html로 둔갑하지 않고 404여야 한다
  code=$(fetch "$BASE/assets/nothing-here.js")
  [ "$code" = 404 ] || { echo "없는 /assets/ 파일 상태 $code (기대 404)"; return 1; }
  if grep -q 'id="root"' "$TMP/b"; then echo "없는 /assets/ 파일에 index.html이 나감"; return 1; fi
}

t4() {
  code=$(fetch "$BASE/api/work-types")
  [ "$code" = 200 ] || { echo "상태 $code (기대 200)"; return 1; }
  case $(hdr Content-Type) in
    application/json*) ;;
    *) echo "Content-Type='$(hdr Content-Type)' (JSON 기대)"; return 1 ;;
  esac
  n=$(grep -o '"id"' "$TMP/b" | wc -l | tr -d ' ')
  [ "$n" = 8 ] || { echo "작업 타입 ${n}개 (기대 8개): $(cat "$TMP/b")"; return 1; }
}

t5() {
  code=$(fetch "$BASE/projects/1")
  [ "$code" = 200 ] || { echo "상태 $code (기대 200)"; return 1; }
  grep -q 'id="root"' "$TMP/b" || { echo "본문이 화면(index.html)이 아님"; return 1; }
  case $(hdr Cache-Control) in
    *no-cache*) ;;
    *) echo "Cache-Control='$(hdr Cache-Control)' (no-cache 기대)"; return 1 ;;
  esac
}

t6() {
  # /api/없는것 (퍼센트 인코딩)
  code=$(fetch "$BASE/api/%EC%97%86%EB%8A%94%EA%B2%83")
  [ "$code" = 404 ] || { echo "상태 $code (기대 404)"; return 1; }
  case $(hdr Content-Type) in
    application/json*) ;;
    *) echo "Content-Type='$(hdr Content-Type)' (JSON 기대)"; return 1 ;;
  esac
  if grep -qi '<html\|id="root"' "$TMP/b"; then echo "화면 HTML이 나감"; return 1; fi
}

t7() {
  head -c 2097152 /dev/zero | tr '\0' 'a' >"$TMP/big"
  code=$(fetch -X POST -H 'Content-Type: application/json' --data-binary "@$TMP/big" "$BASE/api/work-types")
  json_error "$code" 413 PAYLOAD_TOO_LARGE
}

t8() {
  # 80건을 동시에 보낸다: 초당 10건 + burst 20을 넘으면 429여야 한다
  mkdir -p "$TMP/burst"
  seq 1 80 | xargs -P 40 -I{} sh -c \
    'curl -s -D "$0/{}.head" -o "$0/{}.body" -w "%{http_code}\n" --max-time 30 "$1/api/work-types" >"$0/{}.code" || true' \
    "$TMP/burst" "$BASE"
  first=$(grep -l '^429$' "$TMP"/burst/*.code 2>/dev/null | head -n 1 || true)
  if [ -z "$first" ]; then
    echo "429가 하나도 없음. 상태 분포: $(cat "$TMP"/burst/*.code 2>/dev/null | sort | uniq -c | tr '\n' ' ')"
    return 1
  fi
  base=${first%.code}
  cp "$base.head" "$TMP/h"
  cp "$base.body" "$TMP/b"
  json_error 429 429 TOO_MANY_REQUESTS || return 1
  # 제한 칸이 비워지도록 기다린다(다음 항목에 영향 없게)
  sleep 3
}

t9() {
  code=$(fetch "$BASE/api/work-types")
  [ "$code" = 200 ] || { echo "멈추기 전 /api 상태 $code (기대 200)"; return 1; }
  docker compose stop app >/dev/null 2>&1 || { echo "docker compose stop app 실패"; return 1; }
  # Nginx는 app의 옛 IP를 valid=2s 동안 기억한다. 그 사이 첫 요청은 죽은 IP에 2초(proxy_connect_timeout)
  # 붙들리다 504가 될 수 있다(그 과도기는 14번이 따로 확인한다). 기억이 만료된 뒤(이름 찾기 실패 → 즉시 502)의 상태를 확인한다.
  sleep 3
  code=$(fetch "$BASE/")
  [ "$code" = 200 ] || { echo "app이 멈춘 동안 / 상태 $code (기대 200)"; return 1; }
  grep -q 'id="root"' "$TMP/b" || { echo "app이 멈춘 동안 / 본문이 화면이 아님"; return 1; }
  code=$(fetch "$BASE/api/work-types")
  json_error "$code" 502 WAS_UNAVAILABLE
}

t10() {
  [ -n "$WEB_STARTED" ] || { echo "web 컨테이너가 없어 확인 불가"; return 1; }
  start_app || return 1
  now=$(docker inspect -f '{{.State.StartedAt}}' "$(docker compose ps -q web)" 2>/dev/null || true)
  [ -n "$WEB_STARTED" ] && [ "$now" = "$WEB_STARTED" ] \
    || { echo "web이 재시작됐거나 확인 불가 (처음 '$WEB_STARTED', 지금 '$now')"; return 1; }
}

t11() {
  code=$(fetch -I "$BASE/")
  [ "$code" = 200 ] || { echo "상태 $code (기대 200)"; return 1; }
  server=$(hdr Server)
  [ -n "$server" ] || { echo "Server 헤더가 없어 확인 불가"; return 1; }
  case $server in
    *[0-9]*) echo "Server 헤더에 버전이 노출됨: '$server'"; return 1 ;;
  esac
}

t12() {
  port=$(docker compose port web 80 2>/dev/null || true)
  [ -n "$port" ] || { echo "web 서비스의 80 포트가 게시되지 않음(서비스 없음?)"; return 1; }
  [ "$port" = 127.0.0.1:8080 ] || { echo "web 포트 '$port' (127.0.0.1:8080 기대)"; return 1; }
  # 게시된 포트는 '호스트주소:포트->컨테이너포트' 모양이다. app은 '8080/tcp'(내부 노출)뿐이어야 한다.
  app_ports=$(docker compose ps --format '{{.Ports}}' app 2>/dev/null || true)
  case $app_ports in
    *'->'*) echo "app 포트가 외부에 열려 있음: '$app_ports'"; return 1 ;;
  esac
}

# 13·14번은 본 확인(t13_check, t14_check)이 어떻게 끝나든 app을 되돌려 놓아야 하므로, 한 겹 감싼다.

t13_check() {
  net=$(docker inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{$k}}{{end}}' "$(docker compose ps -q web)" 2>/dev/null || true)
  [ -n "$net" ] || { echo "web 컨테이너의 네트워크를 찾지 못함"; return 1; }
  # WAS는 받은 헤더를 돌려주지 않는다. app을 멈추고 같은 이름(app)의 echo 컨테이너를 세워 Nginx가 WAS로 넘긴 헤더를 직접 본다.
  touch "$TMP/app_stopped"
  docker compose stop app >/dev/null 2>&1 || { echo "docker compose stop app 실패"; return 1; }
  conf='server { listen 8080; location / { default_type text/plain; return 200 "xff=$http_x_forwarded_for\n"; } }'
  docker run -d --name "$ECHO" --network "$net" --network-alias app "$ECHO_IMAGE" \
    sh -c "printf '%s\n' '$conf' > /etc/nginx/conf.d/default.conf && exec nginx -g 'daemon off;'" >/dev/null 2>&1 \
    || { echo "echo 컨테이너를 띄우지 못함"; return 1; }
  # Nginx가 app 주소를 기억하는 동안(valid)에는 죽은 옛 IP로 가서 502/504가 난다. 일꾼(worker)마다 기억이 따로라
  # 한 번 닿았다고 끝이 아니므로, echo가 답한 바로 그 요청의 결과를 본다. 최대 40초까지 같은 요청을 되풀이한다.
  end=$(( $(date +%s) + 40 ))
  code=000
  while :; do
    code=$(fetch -H 'X-Forwarded-For: 9.9.9.9' "$BASE/api/x")
    grep -q '^xff=' "$TMP/b" && break
    [ "$(date +%s)" -lt "$end" ] || { echo "40초 안에 echo 컨테이너가 응답하지 않음 (마지막 상태 $code)"; return 1; }
    sleep 1
  done
  seen=$(sed -n 's/^xff=//p' "$TMP/b" | tr -d '\r')
  case $seen in
    *9.9.9.9*) echo "사용자가 보낸 값이 WAS까지 감: X-Forwarded-For='$seen'"; return 1 ;;
  esac
  case $seen in
    ''|*[!0-9.]*) echo "X-Forwarded-For가 IP 하나가 아님: '$seen'"; return 1 ;;
  esac
}

t13() {
  rc=0
  t13_check || rc=1
  docker rm -f "$ECHO" >/dev/null 2>&1 || true
  restored=$(start_app) || { echo "app 복구 실패: $restored"; rc=1; }
  return $rc
}

t14_check() {
  # 평소처럼 app이 요청을 받던 상태를 만든다. Nginx 일꾼(worker)마다 app 주소를 따로 기억하므로 여러 번 보낸다.
  i=0
  while [ "$i" -lt 40 ]; do
    code=$(fetch "$BASE/api/work-types")
    [ "$code" = 200 ] || { echo "멈추기 전 /api 상태 $code (기대 200)"; return 1; }
    i=$((i + 1))
    sleep 0.1
  done
  touch "$TMP/app_stopped"
  docker compose stop app >/dev/null 2>&1 || { echo "docker compose stop app 실패"; return 1; }
  sleep 3
  # 한 건이 아니라 열 건을 동시에 보낸다. 일꾼이 여럿이고 기억이 따로라, 한 건은 기억이 이미 지워진 일꾼에 닿아 우연히 502가 될 수 있다.
  rm -rf "$TMP/p"
  mkdir -p "$TMP/p"
  seq 1 10 | xargs -P 10 -I{} sh -c \
    'curl -s -D "$0/{}.head" -o "$0/{}.body" -w "%{http_code} %{time_total}\n" --max-time 30 "$1/api/work-types" >"$0/{}.res" || true' \
    "$TMP/p" "$BASE"
  bad=0
  for n in 1 2 3 4 5 6 7 8 9 10; do
    read -r code secs <"$TMP/p/$n.res" || true
    cp "$TMP/p/$n.head" "$TMP/h"
    cp "$TMP/p/$n.body" "$TMP/b"
    if ! json_error "${code:-000}" 502 WAS_UNAVAILABLE >/dev/null || ! awk -v t="${secs:-99}" 'BEGIN { exit !(t < 2.5) }'; then
      bad=$((bad + 1))
    fi
  done
  if [ "$bad" -ne 0 ]; then
    dist=$(cat "$TMP"/p/*.res | awk '{ printf "%s(%.1fs)\n", $1, $2 }' | sort | uniq -c | tr '\n' ' ')
    echo "10건 중 ${bad}건이 '502 + 2.5초 미만'이 아님. 분포: $dist"
    return 1
  fi
}

t14() {
  rc=0
  t14_check || rc=1
  restored=$(start_app) || { echo "app 복구 실패: $restored"; rc=1; }
  return $rc
}

# run <번호> <이름>: t<번호>를 실행해 결과를 출력한다
run() {
  if reason=$("t$1"); then
    printf 'PASS  %2s. %s\n' "$1" "$2"
    PASS=$((PASS + 1))
  else
    printf 'FAIL  %2s. %s\n        이유: %s\n' "$1" "$2" "$reason"
    FAIL=$((FAIL + 1))
  fi
}

# ---- 스택 기동 ----------------------------------------------------------------

echo "== docker compose up --build (healthy까지 최대 300초 대기) =="
if ! docker compose up --build -d --wait --wait-timeout 300; then
  echo "경고: 스택이 healthy가 되지 못했다. 그래도 항목은 모두 실행한다."
fi
WEB_ID=$(docker compose ps -q web 2>/dev/null || true)
WEB_STARTED=
if [ -n "$WEB_ID" ]; then
  WEB_STARTED=$(docker inspect -f '{{.State.StartedAt}}' "$WEB_ID" 2>/dev/null || true)
fi

echo
echo "== Web 관문 테스트 =="
run 1  "localhost:8080/ 이 화면(index.html)을 돌려준다"
run 2  "index.html은 캐시하지 않는다(no-cache)"
run 3  "/assets/ 파일은 1년 캐시(immutable)한다"
run 4  "/api/work-types가 WAS까지 가서 기본 8개를 돌려준다"
run 5  "화면 주소(/projects/1)로 바로 들어와도 화면이 나온다(SPA fallback)"
run 6  "없는 API(/api/없는것)는 화면 HTML이 아니라 WAS의 404 JSON이다"
run 7  "1MB 넘는 요청 본문은 413 JSON(PAYLOAD_TOO_LARGE)이다"
run 8  "짧은 시간에 너무 많은 API 요청은 429 JSON(TOO_MANY_REQUESTS)이다"
run 9  "WAS를 멈춰도 화면은 나오고, /api는 502 JSON(WAS_UNAVAILABLE)이다"
run 10 "WAS를 다시 켜면 Nginx 재시작 없이 /api가 다시 된다"
run 11 "응답 헤더에 Nginx 버전이 없다"
run 12 "web은 127.0.0.1:8080에만 열려 있고 app은 외부에 열려 있지 않다"
run 13 "사용자가 보낸 X-Forwarded-For는 WAS까지 가지 않는다(위조 불가)"
run 14 "WAS가 멈추고 약 3초 뒤의 요청은 504가 아니라 바로 502다"

echo
echo "$PASS/$TOTAL PASS"
echo "스택은 켜 둔 채로 끝낸다. 브라우저: http://localhost:8080  /  내리기: docker compose down"
[ "$FAIL" -eq 0 ]
