package com.nexora.record;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * 작업 타입: 이력의 분류 (예: 버그 수정, 문의 응대). 화면에서 추가할 수 있다 (ADR-0013 결정 2).
 * 이름을 바꾸는 메서드가 없다. 바꾸면 이미 쓴 이력의 분류까지 바뀌기 때문이다 (결정 4).
 */
@Entity
@Table(name = "work_type")
public class WorkType {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 50)
    private String name;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected WorkType() {
    }

    public WorkType(String name) {
        this.name = name;
        this.createdAt = Instant.now();
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public Instant getCreatedAt() { return createdAt; }
}
