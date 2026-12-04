package com.nexora.record;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * 상태 변경 한 줄: 추가만 하고 고치거나 지우지 않는다 (ADR-0004).
 * 그래서 setter가 없다. DB도 앱 계정의 UPDATE/DELETE를 권한과 트리거로 거부한다(V1).
 */
@Entity
@Table(name = "status_change")
public class StatusChange {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "record_id", nullable = false)
    private Long recordId;

    /** 이력을 처음 만들 때는 이전 상태가 없다(null) */
    @Enumerated(EnumType.STRING)
    @Column(name = "from_status", length = 30)
    private WorkStatus fromStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "to_status", nullable = false, length = 30)
    private WorkStatus toStatus;

    /** 왜 바뀌었나 (예: 반려 사유) */
    @Column(columnDefinition = "text")
    private String memo;

    @Column(name = "changed_by", nullable = false, length = 100)
    private String changedBy;

    @Column(name = "changed_at", nullable = false)
    private Instant changedAt;

    protected StatusChange() {
    }

    public StatusChange(Long recordId, WorkStatus fromStatus, WorkStatus toStatus, String memo,
                        String changedBy, Instant changedAt) {
        this.recordId = recordId;
        this.fromStatus = fromStatus;
        this.toStatus = toStatus;
        this.memo = memo;
        this.changedBy = changedBy;
        this.changedAt = changedAt;
    }

    public Long getId() { return id; }
    public Long getRecordId() { return recordId; }
    public WorkStatus getFromStatus() { return fromStatus; }
    public WorkStatus getToStatus() { return toStatus; }
    public String getMemo() { return memo; }
    public String getChangedBy() { return changedBy; }
    public Instant getChangedAt() { return changedAt; }
}
