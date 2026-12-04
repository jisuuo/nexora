package com.nexora.project;

import static org.assertj.core.api.Assertions.assertThat;

import com.nexora.support.ApiTestBase;
import java.util.Map;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** 프로젝트 API: POST/GET /api/projects (ADR-0012 결정 3) */
class ProjectApiTest extends ApiTestBase {

    @Autowired
    ProjectRepository projects;

    @Test
    @DisplayName("[정상] 프로젝트를 등록하면 201과 번호를 돌려준다")
    void register() {
        // Given: 처음 보는 이름
        String name = unique("A사 쇼핑몰");

        // When: 등록
        var res = post("/api/projects", Map.of("name", name));

        // Then: 201, DB가 정한 번호가 채워져 있음
        assertThat(res.getStatusCode().value()).isEqualTo(201);
        assertThat(res.getBody()).containsEntry("name", name);
        assertThat(res.getBody().get("id")).isNotNull();
    }

    @Test
    @DisplayName("[거부] 이미 있는 이름이면 409 DUPLICATE_NAME")
    void duplicateName() {
        // Given: 이미 등록된 이름
        String name = unique("B사 ERP");
        post("/api/projects", Map.of("name", name));

        // When: 같은 이름으로 다시 등록
        var res = post("/api/projects", Map.of("name", name));

        // Then: 409, 화면이 구분할 수 있는 code
        assertThat(res.getStatusCode().value()).isEqualTo(409);
        assertThat(res.getBody()).containsEntry("code", "DUPLICATE_NAME");
    }

    @Test
    @DisplayName("[거부] 이름이 비어 있으면 400 VALIDATION_FAILED")
    void blankName() {
        var res = post("/api/projects", Map.of("name", " "));

        assertThat(res.getStatusCode().value()).isEqualTo(400);
        assertThat(res.getBody()).containsEntry("code", "VALIDATION_FAILED");
    }

    @Test
    @DisplayName("[충돌] 같은 이름으로 동시에 20건 등록해도 1건만 생기고, 나머지는 500이 아니라 409")
    void concurrentSameName() throws Exception {
        // Given: 아직 없는 이름
        String name = unique("C사 동시");

        // When: 20개 스레드가 동시에 등록 (WAS의 1차 확인을 여럿이 함께 통과하는 상황)
        var statuses = runConcurrently(20,
                () -> post("/api/projects", Map.of("name", name)).getStatusCode().value());

        // Then: 201 한 번, 나머지는 모두 409 (DB UNIQUE가 막은 것도 409로 바뀜)
        assertThat(statuses).filteredOn(s -> s == 201).hasSize(1);
        assertThat(statuses).filteredOn(s -> s == 409).hasSize(19);
        assertThat(projects.existsByName(name)).isTrue();
        assertThat(projects.findAll()).filteredOn(p -> p.getName().equals(name)).hasSize(1);
    }
}
