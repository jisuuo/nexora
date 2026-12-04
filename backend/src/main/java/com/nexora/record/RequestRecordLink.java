package com.nexora.record;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;

/**
 * 요청–이력 연결 한 줄: 화살표 하나가 한 줄이다 (ADR-0003, N:M).
 * (요청 번호, 이력 번호) 두 칸이 합쳐서 기본키다. 같은 연결이 두 번 저장되지 않게 DB가 막는다(ADR-0006).
 */
@Entity
@Table(name = "request_record_link")
@IdClass(RequestRecordLink.Key.class)
public class RequestRecordLink {

    /** 기본키(두 칸)를 담는 틀 */
    public record Key(Long requestId, Long recordId) {
    }

    @Id
    @Column(name = "request_id")
    private Long requestId;

    @Id
    @Column(name = "record_id")
    private Long recordId;

    protected RequestRecordLink() {
    }

    public RequestRecordLink(Long requestId, Long recordId) {
        this.requestId = requestId;
        this.recordId = recordId;
    }

    public Long getRequestId() { return requestId; }
    public Long getRecordId() { return recordId; }
}
