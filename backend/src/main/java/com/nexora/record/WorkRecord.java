package com.nexora.record;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * 이력: 개발자의 해석과 판단 (ADR-0003).
 * 현재 상태와 버전은 setter가 없다. 상태 변경 기능(WorkRecordRepository.changeStatusIfVersionMatches의 UPDATE 한 문장)으로만 바뀐다(ADR-0004).
 * 일부러 JPA의 @Version을 쓰지 않는다. Hibernate는 모든 칸을 UPDATE하는데,
 * 앱 계정은 current_status, version, updated_at만 고칠 수 있다(ADR-0011). 그래서 이 엔티티는 읽고 추가하는 용도다.
 */
@Entity
@Table(name = "work_record")
public class WorkRecord {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "project_id", nullable = false)
    private Long projectId;

    /** 같은 업무 폴더(record)의 엔티티라 직접 연결한다. 이름은 화면에 함께 보여 준다 */
    @ManyToOne(optional = false)
    @JoinColumn(name = "work_type_id", nullable = false)
    private WorkType workType;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(columnDefinition = "text")
    private String reason;

    @Column(columnDefinition = "text")
    private String approach;

    @Enumerated(EnumType.STRING)
    @Column(name = "current_status", nullable = false, length = 30)
    private WorkStatus currentStatus;

    @Column(nullable = false)
    private long version;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected WorkRecord() {
    }

    /** 이력은 항상 분석에서, 버전 0으로 시작한다 (ADR-0014 결정 1) */
    public WorkRecord(Long projectId, WorkType workType, String title, String reason, String approach) {
        this.projectId = projectId;
        this.workType = workType;
        this.title = title;
        this.reason = reason;
        this.approach = approach;
        this.currentStatus = WorkStatus.ANALYSIS;
        this.version = 0;
        this.createdAt = Instant.now();
        this.updatedAt = this.createdAt;
    }

    public Long getId() { return id; }
    public Long getProjectId() { return projectId; }
    public WorkType getWorkType() { return workType; }
    public String getTitle() { return title; }
    public String getReason() { return reason; }
    public String getApproach() { return approach; }
    public WorkStatus getCurrentStatus() { return currentStatus; }
    public long getVersion() { return version; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
