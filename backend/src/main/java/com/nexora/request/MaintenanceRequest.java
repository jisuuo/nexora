package com.nexora.request;

import jakarta.persistence.*;
import java.time.Instant;

/**
 * 요청: 밖에서 들어온 사실(ADR-0003). 원문은 고치지 않으므로 setter가 없다.
 * DB 트리거도 UPDATE를 거부한다(V1 마이그레이션).
 */
@Entity
@Table(name = "maintenance_request")
public class MaintenanceRequest {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "project_id", nullable = false)
    private Long projectId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private RequestChannel channel;

    /** 입구가 주는 고유 ID. (channel, externalId)가 같으면 같은 원문이다. */
    @Column(name = "external_id", nullable = false, length = 200)
    private String externalId;

    @Column(nullable = false, length = 100)
    private String sender;

    @Column(name = "raw_content", nullable = false, columnDefinition = "text")
    private String rawContent;

    @Column(name = "received_at", nullable = false)
    private Instant receivedAt;

    protected MaintenanceRequest() {
    }

    public MaintenanceRequest(Long projectId, RequestChannel channel, String externalId, String sender, String rawContent) {
        this.projectId = projectId;
        this.channel = channel;
        this.externalId = externalId;
        this.sender = sender;
        this.rawContent = rawContent;
        this.receivedAt = Instant.now();
    }

    public Long getId() { return id; }
    public Long getProjectId() { return projectId; }
    public RequestChannel getChannel() { return channel; }
    public String getExternalId() { return externalId; }
    public String getSender() { return sender; }
    public String getRawContent() { return rawContent; }
    public Instant getReceivedAt() { return receivedAt; }
}
