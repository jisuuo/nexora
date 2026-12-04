package com.nexora.record;

import com.nexora.request.MaintenanceRequestController.RequestResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 이력 API (ADR-0003, 0004, 0005, 0014).
 * 이력은 번호만으로 찾을 수 있어 상세·상태 변경은 /api/records/{id}로 둔다
 * (프로젝트 번호를 또 받으면 "이력이 그 프로젝트 것인가"를 한 번 더 검사해야 한다).
 */
@RestController
@RequestMapping("/api")
public class WorkRecordController {

    private final WorkRecordService service;

    public WorkRecordController(WorkRecordService service) {
        this.service = service;
    }

    /** 들어오는 값(봉투): 이력 작성. 요청 번호는 없어도 된다(자체 작업) */
    public record CreateRecordCommand(
            @NotNull Long workTypeId,
            @NotBlank @Size(max = 200) String title,
            String reason,
            String approach,
            List<@NotNull Long> requestIds) {
    }

    /** 들어오는 값(봉투): 상태 변경. version은 화면이 조회 때 받아 둔 값이다(ADR-0005). 변경 주체는 받지 않는다(ADR-0014) */
    public record ChangeStatusCommand(@NotNull WorkStatus toStatus, @NotNull Long version, String memo) {
    }

    /** 나가는 값(봉투): 이력 */
    public record RecordResponse(Long id, Long projectId, Long workTypeId, String workTypeName,
                                 String title, String reason, String approach,
                                 WorkStatus currentStatus, long version,
                                 Instant createdAt, Instant updatedAt) {
        static RecordResponse from(WorkRecord r) {
            return new RecordResponse(r.getId(), r.getProjectId(), r.getWorkType().getId(), r.getWorkType().getName(),
                    r.getTitle(), r.getReason(), r.getApproach(), r.getCurrentStatus(), r.getVersion(),
                    r.getCreatedAt(), r.getUpdatedAt());
        }
    }

    /** 나가는 값(봉투): 상태 변경 한 줄. fromStatus가 null이면 이력을 처음 만든 줄이다 */
    public record StatusChangeResponse(Long id, WorkStatus fromStatus, WorkStatus toStatus, String memo,
                                       String changedBy, Instant changedAt) {
        static StatusChangeResponse from(StatusChange c) {
            return new StatusChangeResponse(c.getId(), c.getFromStatus(), c.getToStatus(), c.getMemo(),
                    c.getChangedBy(), c.getChangedAt());
        }
    }

    /** 나가는 값(봉투): 지금 상태에서 갈 수 있는 상태 하나와 그곳으로 갈 때 메모가 꼭 필요한지 (ADR-0016 결정 2) */
    public record AllowedNextStatus(WorkStatus status, boolean memoRequired) {
    }

    /** 나가는 값(봉투): 이력 + 연결된 요청 + 상태 변경 기록(시간순) + 갈 수 있는 상태(선언 순서, 운영 배포는 빈 목록) */
    public record RecordDetailResponse(RecordResponse record, List<RequestResponse> requests,
                                       List<StatusChangeResponse> statusChanges,
                                       List<AllowedNextStatus> allowedNextStatuses) {
    }

    @PostMapping("/projects/{projectId}/records")
    @ResponseStatus(HttpStatus.CREATED)
    public RecordResponse create(@PathVariable Long projectId, @Valid @RequestBody CreateRecordCommand body) {
        return RecordResponse.from(service.create(projectId, body.workTypeId(), body.title().strip(),
                body.reason(), body.approach(), body.requestIds()));
    }

    @GetMapping("/projects/{projectId}/records")
    public List<RecordResponse> list(@PathVariable Long projectId) {
        return service.listByProject(projectId).stream().map(RecordResponse::from).toList();
    }

    @GetMapping("/records/{id}")
    public RecordDetailResponse detail(@PathVariable Long id) {
        var d = service.detail(id);
        var current = d.record().getCurrentStatus();
        return new RecordDetailResponse(
                RecordResponse.from(d.record()),
                d.requests().stream().map(RequestResponse::from).toList(),
                d.statusChanges().stream().map(StatusChangeResponse::from).toList(),
                current.nextStatuses().stream()
                        .map(to -> new AllowedNextStatus(to, current.requiresMemoTo(to)))
                        .toList());
    }

    /** 상태 변경. 성공하면 200과 바뀐 이력(새 상태, 새 버전). 낡은 버전은 409, 규칙 위반은 422 */
    @PostMapping("/records/{id}/status-changes")
    public RecordResponse changeStatus(@PathVariable Long id, @Valid @RequestBody ChangeStatusCommand body) {
        return RecordResponse.from(service.changeStatus(id, body.toStatus(), body.version(), body.memo()));
    }
}
