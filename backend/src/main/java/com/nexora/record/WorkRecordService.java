package com.nexora.record;

import com.nexora.common.BadRequestException;
import com.nexora.common.InvalidTransitionException;
import com.nexora.common.NotFoundException;
import com.nexora.common.VersionConflictException;
import com.nexora.project.ProjectService;
import com.nexora.request.MaintenanceRequest;
import com.nexora.request.MaintenanceRequestService;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WorkRecordService {

    private final WorkRecordRepository records;
    private final StatusChangeRepository changes;
    private final RequestRecordLinkRepository links;
    private final ProjectService projects;
    private final WorkTypeService workTypes;
    private final MaintenanceRequestService requests;
    private final String actor;

    public WorkRecordService(WorkRecordRepository records, StatusChangeRepository changes,
                             RequestRecordLinkRepository links, ProjectService projects,
                             WorkTypeService workTypes, MaintenanceRequestService requests,
                             @Value("${nexora.actor}") String actor) {
        this.records = records;
        this.changes = changes;
        this.links = links;
        this.projects = projects;
        this.workTypes = workTypes;
        this.requests = requests;
        this.actor = actor; // 변경 주체. 브라우저가 보낸 값은 믿지 않는다 (ADR-0014 결정 5)
    }

    /** 이력 상세: 이력 + 연결된 요청 + 상태 변경 기록(시간순) */
    public record RecordDetail(WorkRecord record, List<MaintenanceRequest> requests, List<StatusChange> statusChanges) {
    }

    /** 409 응답의 detail: 지금 상태. 화면이 "다른 곳에서 먼저 변경됨"과 함께 보여 준다 (ADR-0005) */
    public record CurrentState(WorkStatus currentStatus, long version, Instant changedAt, String changedBy) {
    }

    /**
     * 이력 생성. 아래가 모두 한 트랜잭션이다. 하나라도 실패하면 이력도 기록도 연결도 남지 않는다 (ADR-0004).
     * 확인 순서: 프로젝트(404) → 작업 타입(400) → 연결할 요청(400, 같은 프로젝트의 것이어야 함)
     */
    @Transactional
    public WorkRecord create(Long projectId, Long workTypeId, String title, String reason, String approach,
                             List<Long> requestIds) {
        projects.get(projectId);
        var workType = workTypes.get(workTypeId);
        // 같은 번호를 두 번 보내도 연결은 한 줄이다. (request_record_link의 PK가 최후 방어)
        var distinctIds = new LinkedHashSet<>(requestIds == null ? List.<Long>of() : requestIds);
        requests.getAllInProject(projectId, distinctIds);

        var record = records.save(new WorkRecord(projectId, workType, title, reason, approach));
        // 첫 줄: 없음 → 분석 (ADR-0014 결정 1)
        changes.save(new StatusChange(record.getId(), null, WorkStatus.ANALYSIS, null, actor, record.getCreatedAt()));
        links.saveAll(distinctIds.stream().map(rid -> new RequestRecordLink(rid, record.getId())).toList());
        return record;
    }

    @Transactional(readOnly = true)
    public List<WorkRecord> listByProject(Long projectId) {
        projects.get(projectId);
        return records.findByProject(projectId);
    }

    @Transactional(readOnly = true)
    public RecordDetail detail(Long recordId) {
        var record = get(recordId);
        var linkedIds = links.findByRecordIdOrderByRequestIdAsc(recordId).stream()
                .map(RequestRecordLink::getRequestId)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        var linkedRequests = requests.getAllInProject(record.getProjectId(), linkedIds);
        return new RecordDetail(record, linkedRequests, changes.findByRecordIdOrderByChangedAtAscIdAsc(recordId));
    }

    /**
     * 상태 변경 (ADR-0004, 0005, 0014 결정 7). 아래가 모두 한 트랜잭션이다.
     * 검사 순서: 이력(404) → 버전(409) → 전이 규칙(422) → 필수 메모(400) → 버전 조건 UPDATE(0행이면 409) → 기록 추가
     *
     * 버전을 규칙보다 먼저 보는 이유: 버전이 낡았다면 사용자가 보고 판단한 상태 자체가 틀렸다.
     * 이때 "규칙 위반"이라고 답하면 엉뚱한 안내가 된다.
     * 먼저 하는 버전 확인은 빠른 안내용이다. 진짜 방어선은 UPDATE 문 안의 버전 조건이다(확인과 변경이 한 문장).
     */
    @Transactional
    public WorkRecord changeStatus(Long recordId, WorkStatus to, long version, String memo) {
        var record = get(recordId);
        if (record.getVersion() != version) {
            throw versionConflict(record);
        }
        var from = record.getCurrentStatus();
        if (!from.canChangeTo(to)) {
            throw new InvalidTransitionException(from + "에서 " + to + "(으)로는 바꿀 수 없습니다");
        }
        var cleanMemo = (memo == null || memo.isBlank()) ? null : memo.strip();
        if (from.requiresMemoTo(to) && cleanMemo == null) {
            throw new BadRequestException(from + "에서 " + to + "(으)로 바꾸려면 메모(이유)가 필요합니다");
        }

        var now = Instant.now();
        int updated = records.changeStatusIfVersionMatches(recordId, version, to, now);
        if (updated == 0) {
            // 위의 버전 확인과 이 UPDATE 사이에 다른 요청이 먼저 바꿨다. 이 예외로 트랜잭션이 롤백된다.
            // UPDATE가 0행이어도 PostgreSQL은 오류가 아니므로 이 트랜잭션에서 계속 조회할 수 있다.
            throw versionConflict(get(recordId));
        }
        changes.save(new StatusChange(recordId, from, to, cleanMemo, actor, now));
        return get(recordId); // 영속성 컨텍스트가 비워졌으므로 DB의 새 값(상태, 버전)을 읽는다
    }

    private WorkRecord get(Long recordId) {
        return records.findById(recordId)
                .orElseThrow(() -> new NotFoundException("이력이 없습니다: " + recordId));
    }

    private VersionConflictException versionConflict(WorkRecord current) {
        var last = changes.findFirstByRecordIdOrderByChangedAtDescIdDesc(current.getId()).orElseThrow();
        var state = new CurrentState(current.getCurrentStatus(), current.getVersion(), last.getChangedAt(), last.getChangedBy());
        return new VersionConflictException("다른 곳에서 먼저 변경되었습니다. 새로고침한 뒤 다시 시도하세요", state);
    }
}
