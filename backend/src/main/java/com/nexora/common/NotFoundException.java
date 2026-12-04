package com.nexora.common;

/** 대상이 없을 때 → HTTP 404 */
public class NotFoundException extends RuntimeException {
    public NotFoundException(String message) {
        super(message);
    }
}
