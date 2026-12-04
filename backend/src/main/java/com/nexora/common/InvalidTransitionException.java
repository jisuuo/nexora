package com.nexora.common;

/** 상태 전이 규칙에 없는 변경 (예: 분석 → 고객 검수) → HTTP 422 INVALID_TRANSITION (ADR-0014) */
public class InvalidTransitionException extends RuntimeException {
    public InvalidTransitionException(String message) {
        super(message);
    }
}
