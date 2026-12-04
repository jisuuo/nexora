#!/bin/sh
# WAS 전용 DB 계정을 만든다 (ADR-0011).
# PostgreSQL 컨테이너가 처음 만들어질 때(볼륨이 비어 있을 때) 딱 한 번 실행된다.
# 이미 데이터가 있는 DB에는 실행되지 않는다. 서버 배포 때 Flyway로 옮길 예정이다.
set -eu

# 비밀번호는 셸 문자열에 직접 넣지 않고 psql 변수(:'app_password')로 넘긴다.
# 비밀번호에 따옴표 같은 특수문자가 있어도 SQL이 깨지지 않는다.
psql -v ON_ERROR_STOP=1 \
     --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
     -v app_password="$DB_APP_PASSWORD" <<'EOSQL'
CREATE ROLE nexora_app LOGIN PASSWORD :'app_password';
GRANT CONNECT ON DATABASE nexora TO nexora_app;
EOSQL
