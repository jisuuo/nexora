package com.nexora.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.nexora.support.ApiTestBase;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** 요청 접수 API: POST/GET /api/projects/{id}/requests (ADR-0012 결정 1·2) */
class MaintenanceRequestApiTest extends ApiTestBase {

    @Autowired
    MaintenanceRequestRepository requests;

    long projectId;

    @BeforeEach
    void newProject() {
        // 테스트마다 새 프로젝트 (앱 계정은 데이터를 지울 수 없으므로)
        var res = post("/api/projects", Map.of("name", unique("요청 테스트")));
        projectId = ((Number) res.getBody().get("id")).longValue();
    }

    private Map<String, String> manual(String key, String content) {
        return Map.of("idempotencyKey", key, "sender", "김고객", "rawContent", content);
    }

    private String requestsPath() {
        return "/api/projects/" + projectId + "/requests";
    }

    @Test
    @DisplayName("[정상] 처음 접수하면 201과 요청을 돌려준다")
    void receive() {
        var res = post(requestsPath(), manual(unique("k"), "로그인이 안 돼요"));

        assertThat(res.getStatusCode().value()).isEqualTo(201);
        assertThat(res.getBody()).containsEntry("channel", "MANUAL")
                .containsEntry("rawContent", "로그인이 안 돼요");
    }

    @Test
    @DisplayName("[멱등] 같은 키로 다시 보내면 200과 이미 저장된 요청을 돌려주고, 새로 만들지 않는다")
    void sameKeyAgain() {
        // Given: 키 k로 한 번 접수됨 (저장 버튼을 누름)
        String key = unique("k");
        var first = post(requestsPath(), manual(key, "로그인이 안 돼요"));

        // When: 같은 키로 다시 보냄 (버튼을 한 번 더 누름 / 네트워크 재시도)
        var second = post(requestsPath(), manual(key, "로그인이 안 돼요"));

        // Then: 200, 같은 요청 번호, DB에는 1건
        assertThat(second.getStatusCode().value()).isEqualTo(200);
        assertThat(second.getBody().get("id")).isEqualTo(first.getBody().get("id"));
        assertThat(requests.findByChannelAndExternalId(RequestChannel.MANUAL, key)).isPresent();
        assertThat(requests.findByProjectIdOrderByReceivedAtDesc(projectId)).hasSize(1);
    }

    @Test
    @DisplayName("[충돌] 같은 키로 동시에 20건 보내도 1건만 저장되고, 나머지는 500이 아니라 200")
    void concurrentSameKey() throws Exception {
        String key = unique("race");

        // When: 20개 스레드가 같은 키로 동시에 접수
        var statuses = runConcurrently(20,
                () -> post(requestsPath(), manual(key, "동시 제출")).getStatusCode().value());

        // Then: 201 한 번, 200 열아홉 번, DB에는 1건
        assertThat(statuses).filteredOn(s -> s == 201).hasSize(1);
        assertThat(statuses).filteredOn(s -> s == 200).hasSize(19);
        assertThat(requests.findByProjectIdOrderByReceivedAtDesc(projectId)).hasSize(1);
    }

    @Test
    @DisplayName("[정상] 키가 다르면 같은 문장이어도 별개의 요청이다 (다른 날 같은 내용)")
    void differentKeySameContent() {
        post(requestsPath(), manual(unique("mon"), "로그인 안 돼요"));
        var res = post(requestsPath(), manual(unique("thu"), "로그인 안 돼요"));

        assertThat(res.getStatusCode().value()).isEqualTo(201);
        assertThat(requests.findByProjectIdOrderByReceivedAtDesc(projectId)).hasSize(2);
    }

    @Test
    @DisplayName("[거부] 없는 프로젝트에 접수하면 404 NOT_FOUND")
    void unknownProject() {
        var res = post("/api/projects/999999/requests", manual(unique("k"), "x"));

        assertThat(res.getStatusCode().value()).isEqualTo(404);
        assertThat(res.getBody()).containsEntry("code", "NOT_FOUND");
    }

    @Test
    @DisplayName("[거부] 원문이 비어 있으면 400 VALIDATION_FAILED")
    void blankContent() {
        var res = post(requestsPath(), manual(unique("k"), " "));

        assertThat(res.getStatusCode().value()).isEqualTo(400);
        assertThat(res.getBody()).containsEntry("code", "VALIDATION_FAILED");
    }

    @Test
    @DisplayName("[정상] 요청 목록은 최근에 받은 것부터 보여 준다")
    void listNewestFirst() {
        post(requestsPath(), manual(unique("k"), "첫 번째"));
        post(requestsPath(), manual(unique("k"), "두 번째"));

        var res = getList(requestsPath());

        assertThat(res.getStatusCode().value()).isEqualTo(200);
        assertThat(res.getBody()).extracting(r -> ((Map<?, ?>) r).get("rawContent"))
                .containsExactly("두 번째", "첫 번째");
    }
}
