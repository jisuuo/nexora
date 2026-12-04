package com.nexora.record;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nexora.support.ApiTestBase;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

/** 작업 타입 API: GET/POST /api/work-types (ADR-0013 결정 2, 4) */
class WorkTypeApiTest extends ApiTestBase {

    /** 앱 계정(nexora_app)으로 연결된 JDBC. WAS를 거치지 않고 DB를 직접 건드릴 때 쓴다 */
    @Autowired
    JdbcTemplate appAccountJdbc;

    private List<String> names() {
        var res = getList("/api/work-types");
        assertThat(res.getStatusCode().value()).isEqualTo(200);
        return res.getBody().stream().map(t -> (String) ((Map<?, ?>) t).get("name")).toList();
    }

    @Test
    @DisplayName("[정상] 작업 타입 목록에 기본 8개가 정해진 순서로 나온다")
    void defaultTypes() {
        assertThat(names()).startsWith(
                "버그 수정", "신규 개발", "리팩터링", "데이터 수정", "문의 응대", "설정 변경", "배포", "기타");
    }

    @Test
    @DisplayName("[정상] 새 작업 타입을 추가하면 201이고 목록에 나온다")
    void addType() {
        // Given: 처음 보는 이름 (화면에서 "보안 점검"을 추가하는 상황)
        String name = unique("보안 점검");

        // When
        var res = post("/api/work-types", Map.of("name", name));

        // Then
        assertThat(res.getStatusCode().value()).isEqualTo(201);
        assertThat(res.getBody()).containsEntry("name", name);
        assertThat(res.getBody().get("id")).isNotNull();
        assertThat(names()).contains(name);
    }

    @Test
    @DisplayName("[거부] 이미 있는 이름이면 409 DUPLICATE_NAME")
    void duplicateName() {
        var res = post("/api/work-types", Map.of("name", "버그 수정"));

        assertThat(res.getStatusCode().value()).isEqualTo(409);
        assertThat(res.getBody()).containsEntry("code", "DUPLICATE_NAME");
    }

    @Test
    @DisplayName("[거부] 이름이 비어 있으면 400 VALIDATION_FAILED")
    void blankName() {
        var res = post("/api/work-types", Map.of("name", " "));

        assertThat(res.getStatusCode().value()).isEqualTo(400);
        assertThat(res.getBody()).containsEntry("code", "VALIDATION_FAILED");
    }

    @Test
    @DisplayName("[충돌] 같은 이름으로 동시에 20건 추가해도 1건만 생기고, 나머지는 500이 아니라 409")
    void concurrentSameName() throws Exception {
        String name = unique("동시 추가");

        var statuses = runConcurrently(20,
                () -> post("/api/work-types", Map.of("name", name)).getStatusCode().value());

        assertThat(statuses).filteredOn(s -> s == 201).hasSize(1);
        assertThat(statuses).filteredOn(s -> s == 409).hasSize(19);
        assertThat(names()).filteredOn(name::equals).hasSize(1);
    }

    @Test
    @DisplayName("[최후 방어] 앱 계정은 작업 타입의 이름을 바꾸거나 지울 수 없다 (이미 쓴 이력의 분류가 바뀌지 않게)")
    void appAccountCannotRenameOrDelete() {
        // Spring이 DB 오류를 감싸므로 가장 안쪽 원인(DB가 보낸 메시지)을 본다.
        // WAS에 이름 변경·삭제 API가 없더라도, DB에 직접 들어온 시도를 권한으로 막는다 (ADR-0011, ADR-0013 결정 4)
        assertThatThrownBy(() -> appAccountJdbc.update("UPDATE work_type SET name = '장애 대응' WHERE name = '버그 수정'"))
                .rootCause().hasMessageContaining("permission denied for table work_type");
        assertThatThrownBy(() -> appAccountJdbc.update("DELETE FROM work_type WHERE name = '기타'"))
                .rootCause().hasMessageContaining("permission denied for table work_type");
    }
}
