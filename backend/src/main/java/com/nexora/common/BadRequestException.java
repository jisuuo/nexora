package com.nexora.common;

/** 요청 값이 업무상 맞지 않을 때 (예: 다른 프로젝트의 요청을 연결) → HTTP 400 */
public class BadRequestException extends RuntimeException {
    public BadRequestException(String message) {
        super(message);
    }
}
