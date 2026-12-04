#!/bin/sh
# 백엔드 테스트를 Docker 안에서 실행한다. 맥북에 Java가 없어도 된다(ADR-0008과 같은 이유).
#
# - 빌드용 이미지(gradle:9-jdk25)는 backend/Dockerfile과 같다.
# - 테스트는 Testcontainers로 테스트 전용 PostgreSQL을 따로 띄운다. compose의 DB와 데이터를 섞지 않는다.
#   그래서 Docker 소켓을 넘겨 준다.
# - Gradle 의존성은 nexora-gradle-cache 볼륨에 저장해 두 번째부터 빨라진다.
#
# 사용법: ./scripts/test-backend.sh            (전체)
#        ./scripts/test-backend.sh --tests '*ProjectApiTest'
set -eu

ROOT=$(cd "$(dirname "$0")/.." && pwd)

docker run --rm \
  -v "$ROOT":/workspace \
  -w /workspace/backend \
  -v nexora-gradle-cache:/home/gradle/.gradle \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -e TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal \
  gradle:9-jdk25 \
  gradle test --no-daemon "$@"
