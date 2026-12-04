package com.nexora.support;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.env.Environment;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.client.RestClient;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;

/**
 * API 테스트의 공통 바탕.
 *
 * 운영과 같은 구성으로 검증한다:
 * - DB 이미지: compose.yaml과 같은 pgvector/pgvector:pg18
 * - 계정: 첫 실행 스크립트(db/init/01-create-app-user.sh)로 앱 계정을 만든다 (ADR-0011)
 * - Flyway는 관리자 계정, 평소 요청(커넥션 풀)은 앱 계정
 * - 호출: 실제 HTTP로 부른다 (Controller → Service → Repository → DB 전부 지남)
 *
 * 주의: 앱 계정에는 DELETE 권한이 없어 테스트 사이에 데이터를 지울 수 없다.
 * 그래서 테스트마다 이름과 키를 새로 만든다(unique()).
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
public abstract class ApiTestBase {

    private static final String APP_PASSWORD = "test-app-password";

    // 모든 테스트 클래스가 컨테이너 하나를 같이 쓴다(한 번만 띄움)
    static final PostgreSQLContainer DB = new PostgreSQLContainer(
            DockerImageName.parse("pgvector/pgvector:pg18").asCompatibleSubstituteFor("postgres"))
            .withDatabaseName("nexora")
            .withUsername("nexora")
            .withPassword("test-admin-password")
            .withEnv("DB_APP_PASSWORD", APP_PASSWORD)
            .withCopyFileToContainer(
                    MountableFile.forHostPath("../db/init/01-create-app-user.sh", 0755),
                    "/docker-entrypoint-initdb.d/01-create-app-user.sh");

    static {
        DB.start();
    }

    @DynamicPropertySource
    static void dbProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", DB::getJdbcUrl);
        registry.add("spring.datasource.username", () -> "nexora_app");
        registry.add("spring.datasource.password", () -> APP_PASSWORD);
        registry.add("spring.flyway.user", DB::getUsername);
        registry.add("spring.flyway.password", DB::getPassword);
    }

    @Autowired
    private Environment env;

    protected RestClient http;

    @BeforeEach
    void setUpHttp() {
        http = RestClient.builder()
                .baseUrl("http://localhost:" + env.getProperty("local.server.port"))
                .defaultStatusHandler(status -> true, (request, response) -> { }) // 4xx/5xx도 예외 없이 받아서 검사한다
                .build();
    }

    @SuppressWarnings("rawtypes")
    protected ResponseEntity<Map> post(String path, Map<String, ?> body) {
        return http.post().uri(path).contentType(MediaType.APPLICATION_JSON).body(body)
                .retrieve().toEntity(Map.class);
    }

    @SuppressWarnings("rawtypes")
    protected ResponseEntity<Map> get(String path) {
        return http.get().uri(path).retrieve().toEntity(Map.class);
    }

    @SuppressWarnings("rawtypes")
    protected ResponseEntity<List> getList(String path) {
        return http.get().uri(path).retrieve().toEntity(List.class);
    }

    /** 테스트마다 겹치지 않는 값. 앱 계정은 데이터를 지울 수 없으므로 매번 새 값을 쓴다 */
    protected static String unique(String prefix) {
        return prefix + "-" + java.util.UUID.randomUUID();
    }

    /** 같은 일을 threads개 스레드에서 "동시에" 시작시키고 결과를 모은다 */
    protected static <T> List<T> runConcurrently(int threads, Callable<T> task) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        try {
            CountDownLatch start = new CountDownLatch(1);
            List<Future<T>> futures = new ArrayList<>();
            for (int i = 0; i < threads; i++) {
                futures.add(pool.submit(() -> {
                    start.await();          // 모두 준비될 때까지 기다렸다가
                    return task.call();     // 한꺼번에 출발
                }));
            }
            start.countDown();
            List<T> results = new ArrayList<>();
            for (Future<T> f : futures) {
                results.add(f.get());
            }
            return results;
        } finally {
            pool.shutdownNow();
        }
    }
}
