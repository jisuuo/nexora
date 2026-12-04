package com.nexora.record;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nexora.support.ApiTestBase;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * 이력 API: 생성·목록·상세, 상태 변경 (ADR-0003, 0004, 0005, 0014)
 *
 * 응답 모양: 이력은 { id, projectId, workTypeId, workTypeName, title, reason, approach, currentStatus, version, ... }
 * 상세는 { record, requests[], statusChanges[](시간순) }
 */
@SuppressWarnings("rawtypes")
class WorkRecordApiTest extends ApiTestBase {

    /** 앱 계정(nexora_app)으로 연결된 JDBC. WAS를 거치지 않고 DB를 직접 건드릴 때 쓴다 */
    @Autowired
    JdbcTemplate appAccountJdbc;

    long projectId;
    long workTypeId;

    @BeforeEach
    void newProjectAndType() {
        // 테스트마다 새 프로젝트 (앱 계정은 데이터를 지울 수 없으므로)
        projectId = id(post("/api/projects", Map.of("name", unique("이력 테스트"))).getBody());
        workTypeId = id((Map) getList("/api/work-types").getBody().get(0));
    }

    // ---------- 도우미 ----------

    private static long id(Map body) {
        return ((Number) body.get("id")).longValue();
    }

    private static long number(Map body, String key) {
        return ((Number) body.get(key)).longValue();
    }

    private long newRequest(long pid) {
        var res = post("/api/projects/" + pid + "/requests",
                Map.of("idempotencyKey", unique("k"), "sender", "김고객", "rawContent", "로그인이 안 돼요"));
        assertThat(res.getStatusCode().value()).isEqualTo(201);
        return id(res.getBody());
    }

    private ResponseEntity<Map> createRecord(long pid, long typeId, String title, List<Long> requestIds) {
        var body = new HashMap<String, Object>();
        body.put("workTypeId", typeId);
        body.put("title", title);
        body.put("reason", "고객이 로그인하지 못한다");
        body.put("approach", "세션 만료 처리를 고친다");
        if (requestIds != null) {
            body.put("requestIds", requestIds);
        }
        return post("/api/projects/" + pid + "/records", body);
    }

    /** 요청 없이 새 이력을 만든다 (분석, 버전 0) */
    private long newRecord(String title) {
        var res = createRecord(projectId, workTypeId, title, null);
        assertThat(res.getStatusCode().value()).isEqualTo(201);
        return id(res.getBody());
    }

    private long newRecord() {
        return newRecord(unique("이력"));
    }

    private ResponseEntity<Map> changeStatus(long recordId, String to, long version, String memo) {
        var body = new HashMap<String, Object>();
        body.put("toStatus", to);
        body.put("version", version);
        if (memo != null) {
            body.put("memo", memo);
        }
        return post("/api/records/" + recordId + "/status-changes", body);
    }

    /** 상태를 바꾸고(200이어야 한다) 새 버전을 돌려준다 */
    private long move(long recordId, long version, String to, String memo) {
        var res = changeStatus(recordId, to, version, memo);
        assertThat(res.getStatusCode().value()).as("%s 로 변경", to).isEqualTo(200);
        return number(res.getBody(), "version");
    }

    private Map detail(long recordId) {
        var res = get("/api/records/" + recordId);
        assertThat(res.getStatusCode().value()).isEqualTo(200);
        return res.getBody();
    }

    private Map recordOf(long recordId) {
        return (Map) detail(recordId).get("record");
    }

    private List<Map> statusChangesOf(long recordId) {
        return (List<Map>) detail(recordId).get("statusChanges");
    }

    // ---------- 이력 생성·조회 ----------

    @Test
    @DisplayName("[정상] 이력을 만들면 201, 상태는 분석, 버전 0, 기록 첫 줄은 '없음→분석'")
    void createRecordStartsAtAnalysis() {
        var res = createRecord(projectId, workTypeId, "로그인 오류 수정", null);

        assertThat(res.getStatusCode().value()).isEqualTo(201);
        assertThat(res.getBody()).containsEntry("title", "로그인 오류 수정")
                .containsEntry("currentStatus", "ANALYSIS")
                .containsEntry("version", 0)
                .containsEntry("projectId", (int) projectId)
                .containsEntry("workTypeId", (int) workTypeId);
        assertThat(res.getBody().get("workTypeName")).isNotNull();

        var changes = statusChangesOf(id(res.getBody()));
        assertThat(changes).hasSize(1);
        assertThat(changes.get(0)).containsEntry("fromStatus", null)
                .containsEntry("toStatus", "ANALYSIS")
                .containsEntry("changedBy", "jisu");
    }

    @Test
    @DisplayName("[정상] 요청 두 개를 연결해 만들면 상세에 두 요청이 나온다")
    void createWithTwoRequests() {
        long r1 = newRequest(projectId);
        long r2 = newRequest(projectId);

        // 같은 번호를 두 번 넣어도 연결은 한 줄이다 (중복 제거)
        var res = createRecord(projectId, workTypeId, "연결 확인", List.of(r1, r2, r1));

        assertThat(res.getStatusCode().value()).isEqualTo(201);
        var linked = (List<Map>) detail(id(res.getBody())).get("requests");
        assertThat(linked).extracting(m -> number(m, "id")).containsExactlyInAnyOrder(r1, r2);
    }

    @Test
    @DisplayName("[정상] 요청 없이 만든 이력(자체 작업)도 만들어진다")
    void createWithoutRequests() {
        // requestIds를 아예 안 보낸 경우와 빈 목록 둘 다
        var omitted = createRecord(projectId, workTypeId, "자체 작업 1", null);
        var empty = createRecord(projectId, workTypeId, "자체 작업 2", List.of());

        assertThat(omitted.getStatusCode().value()).isEqualTo(201);
        assertThat(empty.getStatusCode().value()).isEqualTo(201);
        assertThat((List) detail(id(empty.getBody())).get("requests")).isEmpty();
    }

    @Test
    @DisplayName("[거부] 다른 프로젝트의 요청(또는 없는 요청)은 연결할 수 없다 (400), 이력도 남지 않는다")
    void cannotLinkOtherProjectRequest() {
        long otherProject = id(post("/api/projects", Map.of("name", unique("다른 프로젝트"))).getBody());
        long foreignRequest = newRequest(otherProject);
        long myRequest = newRequest(projectId);

        var foreign = createRecord(projectId, workTypeId, "남의 요청 연결", List.of(myRequest, foreignRequest));
        var missing = createRecord(projectId, workTypeId, "없는 요청 연결", List.of(999_999_999L));

        assertThat(foreign.getStatusCode().value()).isEqualTo(400);
        assertThat(foreign.getBody()).containsEntry("code", "BAD_REQUEST");
        assertThat(missing.getStatusCode().value()).isEqualTo(400);
        // 한 트랜잭션: 연결 확인이 실패하면 이력 자체가 만들어지지 않는다
        assertThat(getList("/api/projects/" + projectId + "/records").getBody()).isEmpty();
    }

    @Test
    @DisplayName("[거부] 없는 작업 타입이면 400, 없는 프로젝트면 404, 제목이 비면 400")
    void invalidCreateInputs() {
        var noType = createRecord(projectId, 999_999_999L, "타입 없음", null);
        var noProject = createRecord(999_999_999L, workTypeId, "프로젝트 없음", null);
        var blankTitle = createRecord(projectId, workTypeId, "  ", null);

        assertThat(noType.getStatusCode().value()).isEqualTo(400);
        assertThat(noProject.getStatusCode().value()).isEqualTo(404);
        assertThat(blankTitle.getStatusCode().value()).isEqualTo(400);
        assertThat(blankTitle.getBody()).containsEntry("code", "VALIDATION_FAILED");
    }

    @Test
    @DisplayName("[정상] 프로젝트의 이력 목록이 최근 변경 순으로 현재 상태·타입 이름·버전과 함께 나온다")
    void listOrderedByRecentChange() {
        long a = newRecord("A 먼저 만듦");
        newRecord("B 두번째");
        newRecord("C 마지막");

        // 만든 순서의 반대(최신이 위): C, B, A
        assertThat(titles()).containsExactly("C 마지막", "B 두번째", "A 먼저 만듦");

        // 가장 오래된 A의 상태를 바꾸면 A가 맨 위로 올라온다
        move(a, 0, "DEVELOPMENT", null);
        assertThat(titles()).containsExactly("A 먼저 만듦", "C 마지막", "B 두번째");

        var first = (Map) getList("/api/projects/" + projectId + "/records").getBody().get(0);
        assertThat(first).containsEntry("currentStatus", "DEVELOPMENT").containsEntry("version", 1);
        assertThat(first.get("workTypeName")).isNotNull();
        assertThat(id(first)).isEqualTo(a);
    }

    private List<String> titles() {
        var res = getList("/api/projects/" + projectId + "/records");
        assertThat(res.getStatusCode().value()).isEqualTo(200);
        return ((List<Map>) res.getBody()).stream().map(m -> (String) m.get("title")).toList();
    }

    @Test
    @DisplayName("[거부] 없는 프로젝트의 이력 목록, 없는 이력의 상세는 404")
    void notFoundReads() {
        var noProject = get("/api/projects/999999999/records");
        var noRecord = get("/api/records/999999999");

        assertThat(noProject.getStatusCode().value()).isEqualTo(404);
        assertThat(noProject.getBody()).containsEntry("code", "NOT_FOUND");
        assertThat(noRecord.getStatusCode().value()).isEqualTo(404);
        assertThat(noRecord.getBody()).containsEntry("code", "NOT_FOUND");
    }

    // ---------- 갈 수 있는 상태 (ADR-0016 결정 2) ----------

    private static Map next(String status, boolean memoRequired) {
        return Map.of("status", status, "memoRequired", memoRequired);
    }

    @Test
    @DisplayName("[정상] 이력 상세에 지금 상태에서 갈 수 있는 상태와 메모 필요 여부가 담긴다 (고객 검수 → 개발(메모 O), 운영 배포(메모 X), 보류(메모 O))")
    void detailHasAllowedNextStatuses() {
        long id = newRecord();
        long v = move(id, 0, "DEVELOPMENT", null);
        v = move(id, v, "DEV_SERVER_DEPLOYED", null);
        move(id, v, "CUSTOMER_REVIEW", null);

        var d = detail(id);

        // 순서는 WorkStatus 선언 순서 (개발, 운영 배포, 보류)
        assertThat((List<Map>) d.get("allowedNextStatuses")).containsExactly(
                next("DEVELOPMENT", true),
                next("PRODUCTION_DEPLOYED", false),
                next("ON_HOLD", true));
        // 기존 필드는 그대로다
        assertThat(d).containsKeys("record", "requests", "statusChanges");
        assertThat((Map) d.get("record")).containsEntry("currentStatus", "CUSTOMER_REVIEW");
    }

    @Test
    @DisplayName("[경계] 운영 배포 이력은 갈 수 있는 상태가 빈 목록이다 (끝 상태)")
    void productionDeployedHasNoNextStatuses() {
        long id = newRecord();
        move(id, 0, "PRODUCTION_DEPLOYED", null); // 분석 → 운영 배포 (간단한 수정, ADR-0013)

        var d = detail(id);

        assertThat((Map) d.get("record")).containsEntry("currentStatus", "PRODUCTION_DEPLOYED");
        assertThat((List) d.get("allowedNextStatuses")).isEmpty();
    }

    // ---------- 상태 변경 ----------

    @Test
    @DisplayName("[정상] 상태를 바꾸면 200, 버전이 1 오르고, 기록에 이전·다음·메모·주체가 한 줄 붙는다 (주체는 서버 설정값)")
    void changeStatusSucceeds() {
        long id = newRecord();
        var body = new HashMap<String, Object>();
        body.put("toStatus", "DEVELOPMENT");
        body.put("version", 0);
        body.put("memo", "개발 착수");
        body.put("changedBy", "해커"); // 브라우저가 보낸 주체는 믿지 않는다 (ADR-0014 결정 5)

        var res = post("/api/records/" + id + "/status-changes", body);

        assertThat(res.getStatusCode().value()).isEqualTo(200);
        assertThat(res.getBody()).containsEntry("currentStatus", "DEVELOPMENT").containsEntry("version", 1);
        var changes = statusChangesOf(id);
        assertThat(changes).hasSize(2);
        assertThat(changes.get(1)).containsEntry("fromStatus", "ANALYSIS")
                .containsEntry("toStatus", "DEVELOPMENT")
                .containsEntry("memo", "개발 착수")
                .containsEntry("changedBy", "jisu");
        assertThat(recordOf(id)).containsEntry("currentStatus", "DEVELOPMENT").containsEntry("version", 1);
    }

    @Test
    @DisplayName("[거부] 규칙에 없는 변경은 422 INVALID_TRANSITION이고, 상태·버전·기록이 그대로다")
    void invalidTransition() {
        long id = newRecord();

        var res = changeStatus(id, "CUSTOMER_REVIEW", 0, null); // 분석 → 고객 검수: 건너뛰기

        assertThat(res.getStatusCode().value()).isEqualTo(422);
        assertThat(res.getBody()).containsEntry("code", "INVALID_TRANSITION");
        assertThat(recordOf(id)).containsEntry("currentStatus", "ANALYSIS").containsEntry("version", 0);
        assertThat(statusChangesOf(id)).hasSize(1);
    }

    @Test
    @DisplayName("[거부] 반려(검수→개발)와 보류로 갈 때 메모가 없으면 400 (메모가 있으면 통과)")
    void memoRequired() {
        long id = newRecord();
        long v = move(id, 0, "DEVELOPMENT", null);
        v = move(id, v, "DEV_SERVER_DEPLOYED", null);
        v = move(id, v, "CUSTOMER_REVIEW", null);

        // 반려: 메모 없음, 공백뿐인 메모 모두 400. 아무것도 바뀌지 않는다
        var noMemo = changeStatus(id, "DEVELOPMENT", v, null);
        var blankMemo = changeStatus(id, "DEVELOPMENT", v, "   ");
        assertThat(noMemo.getStatusCode().value()).isEqualTo(400);
        assertThat(noMemo.getBody()).containsEntry("code", "BAD_REQUEST");
        assertThat(blankMemo.getStatusCode().value()).isEqualTo(400);
        assertThat(recordOf(id)).containsEntry("currentStatus", "CUSTOMER_REVIEW").containsEntry("version", (int) v);
        assertThat(statusChangesOf(id)).hasSize(4);

        // 보류도 메모 필수
        assertThat(changeStatus(id, "ON_HOLD", v, null).getStatusCode().value()).isEqualTo(400);

        // 메모를 쓰면 반려가 된다
        var ok = changeStatus(id, "DEVELOPMENT", v, "버튼 색이 시안과 다르다");
        assertThat(ok.getStatusCode().value()).isEqualTo(200);
    }

    @Test
    @DisplayName("[충돌] 낡은 버전으로 바꾸면 409 VERSION_CONFLICT, 응답에 현재 상태·변경 시각·주체가 있고 기록은 그대로다")
    void staleVersion() {
        long id = newRecord();
        move(id, 0, "DEVELOPMENT", null); // 다른 탭이 먼저 바꿈 (버전 0 → 1)

        var res = changeStatus(id, "PRODUCTION_DEPLOYED", 0, null); // 이 탭은 아직 버전 0을 들고 있다

        assertThat(res.getStatusCode().value()).isEqualTo(409);
        assertThat(res.getBody()).containsEntry("code", "VERSION_CONFLICT");
        var detail = (Map) res.getBody().get("detail");
        assertThat(detail).containsEntry("currentStatus", "DEVELOPMENT")
                .containsEntry("version", 1)
                .containsEntry("changedBy", "jisu");
        assertThat(detail.get("changedAt")).isNotNull();
        assertThat(statusChangesOf(id)).hasSize(2);
        assertThat(recordOf(id)).containsEntry("currentStatus", "DEVELOPMENT").containsEntry("version", 1);
    }

    @Test
    @DisplayName("[충돌] 버전이 낡았으면 규칙 위반 요청도 422가 아니라 409가 먼저다 (ADR-0014 결정 7)")
    void versionCheckedBeforeTransition() {
        long id = newRecord();
        move(id, 0, "DEVELOPMENT", null);

        // 개발 → 고객 검수는 규칙 위반이지만, 버전이 낡았으니 "다른 곳에서 먼저 바뀜"이 맞는 안내다
        var res = changeStatus(id, "CUSTOMER_REVIEW", 0, null);

        assertThat(res.getStatusCode().value()).isEqualTo(409);
        assertThat(res.getBody()).containsEntry("code", "VERSION_CONFLICT");
    }

    @Test
    @DisplayName("[충돌] 반려 루프로 같은 상태(고객 검수)에 돌아와도, 그 전에 연 탭의 변경은 409 (ABA)")
    void abaProblem() {
        long id = newRecord();
        long v = move(id, 0, "DEVELOPMENT", null);
        v = move(id, v, "DEV_SERVER_DEPLOYED", null);
        long oldTabVersion = move(id, v, "CUSTOMER_REVIEW", null); // 탭 A가 이 시점의 화면(고객 검수)을 열어 둔다

        // 탭 B가 반려 루프를 한 바퀴 돈다: 고객 검수 → 개발 → 개발서버 반영 → 고객 검수
        v = move(id, oldTabVersion, "DEVELOPMENT", "반려: 문구 수정 필요");
        v = move(id, v, "DEV_SERVER_DEPLOYED", null);
        v = move(id, v, "CUSTOMER_REVIEW", null);
        assertThat(recordOf(id)).containsEntry("currentStatus", "CUSTOMER_REVIEW"); // 겉보기 상태는 같다
        assertThat(v).isGreaterThan(oldTabVersion);

        // 탭 A가 낡은 버전으로 "운영 배포"를 누른다. 상태만 비교했다면 통과했을 요청이다
        var res = changeStatus(id, "PRODUCTION_DEPLOYED", oldTabVersion, null);

        assertThat(res.getStatusCode().value()).isEqualTo(409);
        assertThat(res.getBody()).containsEntry("code", "VERSION_CONFLICT");
        assertThat(recordOf(id)).containsEntry("currentStatus", "CUSTOMER_REVIEW");
    }

    @Test
    @DisplayName("[충돌] 같은 버전으로 동시에 20건 바꾸면 1건만 성공, 나머지는 409, 500은 0건, 기록은 정확히 1줄 늘어난다")
    void concurrentChanges() throws Exception {
        long id = newRecord();
        int before = statusChangesOf(id).size();

        var statuses = runConcurrently(20,
                () -> changeStatus(id, "DEVELOPMENT", 0, null).getStatusCode().value());

        assertThat(statuses).filteredOn(s -> s == 200).hasSize(1);
        assertThat(statuses).filteredOn(s -> s == 409).hasSize(19);
        assertThat(statuses).filteredOn(s -> s >= 500).isEmpty();
        assertThat(statusChangesOf(id)).hasSize(before + 1);
        assertThat(recordOf(id)).containsEntry("currentStatus", "DEVELOPMENT").containsEntry("version", 1);
    }

    @Test
    @DisplayName("[최후 방어] 앱 계정은 상태 변경 기록을 고치거나 지울 수 없다 (WAS를 거치지 않고 DB에 직접 시도해도)")
    void appAccountCannotTamperWithStatusChange() {
        long id = newRecord();
        long changeId = appAccountJdbc.queryForObject(
                "SELECT id FROM status_change WHERE record_id = ?", Long.class, id);

        // Spring이 DB 오류를 감싸므로 가장 안쪽 원인(DB가 보낸 메시지)을 본다 (ADR-0004, ADR-0011)
        assertThatThrownBy(() -> appAccountJdbc.update("UPDATE status_change SET memo = '조작' WHERE id = ?", changeId))
                .rootCause().hasMessageContaining("permission denied for table status_change");
        assertThatThrownBy(() -> appAccountJdbc.update("DELETE FROM status_change WHERE id = ?", changeId))
                .rootCause().hasMessageContaining("permission denied for table status_change");
        assertThat(statusChangesOf(id)).hasSize(1);
    }

    @Test
    @DisplayName("[거부] 없는 이력의 상태를 바꾸면 404")
    void changeStatusOfMissingRecord() {
        var res = changeStatus(999_999_999L, "DEVELOPMENT", 0, null);

        assertThat(res.getStatusCode().value()).isEqualTo(404);
        assertThat(res.getBody()).containsEntry("code", "NOT_FOUND");
    }
}
