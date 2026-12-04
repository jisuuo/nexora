package com.nexora.common;

/**
 * 입력은 올바르지만 이미 있는 것과 부딪칠 때 → HTTP 409 (ADR-0012 결정 3).
 * code로 어떤 충돌인지 구분한다. 예: DUPLICATE_NAME(프로젝트 이름 중복).
 * T4의 낙관적 락 충돌도 409지만 code가 다르다. 화면은 code를 보고 안내를 고른다.
 */
public class ConflictException extends RuntimeException {

    private final String code;

    public ConflictException(String code, String message) {
        super(message);
        this.code = code;
    }

    public String getCode() {
        return code;
    }
}
