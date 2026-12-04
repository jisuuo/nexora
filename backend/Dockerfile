# 멀티 스테이지 빌드(ADR-0008): 받은 사람의 맥북에 Java가 없어도 된다.

# 1단계: 빌드 전용 이미지 (Gradle + JDK). 결과물(JAR)만 다음 단계로 넘긴다.
FROM gradle:9-jdk25 AS build
WORKDIR /workspace
# 의존성 선언만 먼저 복사 → 소스만 바뀌면 의존성 다운로드 층은 캐시를 재사용한다
COPY settings.gradle build.gradle ./
RUN gradle dependencies --no-daemon -q > /dev/null 2>&1 || true
COPY src ./src
RUN gradle bootJar --no-daemon -q

# 2단계: 실행 전용 이미지 (JRE만). 빌드 도구와 소스는 들어가지 않는다.
FROM eclipse-temurin:25-jre-alpine
WORKDIR /app
RUN addgroup -S app && adduser -S app -G app
COPY --from=build /workspace/build/libs/*.jar app.jar
USER app
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/app/app.jar"]
