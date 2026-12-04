package com.nexora.common;

/** 모든 오류 응답의 공통 모양. detail에는 오류별 추가 정보(예: 409의 현재 상태)를 담는다. */
public record ApiError(String code, String message, Object detail) {
}
