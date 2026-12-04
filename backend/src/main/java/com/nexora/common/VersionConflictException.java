package com.nexora.common;

/**
 * 낡은 버전으로 이력을 바꾸려 할 때 → HTTP 409 VERSION_CONFLICT (ADR-0005).
 * detail에는 지금 상태(현재 상태, 버전, 마지막 변경 시각·주체)를 담아 화면이 안내하게 한다.
 * 프로젝트 이름 중복 같은 ConflictException(DUPLICATE_NAME)과 상태 코드는 같지만 code와 detail이 다르다.
 */
public class VersionConflictException extends RuntimeException {

    private final Object detail;

    public VersionConflictException(String message, Object detail) {
        super(message);
        this.detail = detail;
    }

    public Object getDetail() {
        return detail;
    }
}
