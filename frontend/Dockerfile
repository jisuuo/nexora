# 멀티 스테이지 빌드(ADR-0008): 받은 사람의 맥북에 Node가 없어도 된다.

# 1단계: 빌드 전용 이미지 (Node). 결과물(dist)만 다음 단계로 넘긴다.
FROM node:24-alpine AS build
WORKDIR /workspace
# 의존성 선언만 먼저 복사 → 소스만 바뀌면 npm ci 층은 캐시를 재사용한다
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# 2단계: 실행 전용 이미지 (Nginx만). Node와 소스는 들어가지 않는다.
FROM nginx:1.29-alpine
# 관문 설정은 이미지에 굽는다. conf.d/default.conf만 우리 것으로 바꾼다(ADR-0009)
COPY nginx/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/dist /usr/share/nginx/html
EXPOSE 80
