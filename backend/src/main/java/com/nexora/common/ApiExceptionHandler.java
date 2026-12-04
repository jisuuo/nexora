package com.nexora.common;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * 예외 → HTTP 응답 변환을 한곳에 모은다.
 * 서비스 코드는 HTTP를 모르고 업무 예외만 던진다(티어 안의 계층 분리).
 * 이력 상태 변경의 409(낙관적 락, code가 다르고 detail에 현재 상태를 담음)와 422(전이 규칙)도 여기서 바꾼다(ADR-0014).
 */
@RestControllerAdvice
public class ApiExceptionHandler {

    @ExceptionHandler(NotFoundException.class)
    ResponseEntity<ApiError> handleNotFound(NotFoundException e) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(new ApiError("NOT_FOUND", e.getMessage(), null));
    }

    @ExceptionHandler(BadRequestException.class)
    ResponseEntity<ApiError> handleBadRequest(BadRequestException e) {
        return ResponseEntity.badRequest()
                .body(new ApiError("BAD_REQUEST", e.getMessage(), null));
    }

    @ExceptionHandler(ConflictException.class)
    ResponseEntity<ApiError> handleConflict(ConflictException e) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(new ApiError(e.getCode(), e.getMessage(), null));
    }

    /** 낡은 버전(ADR-0005): 화면이 "다른 곳에서 먼저 변경됨"과 현재 상태를 보여 줄 수 있게 detail을 함께 준다 */
    @ExceptionHandler(VersionConflictException.class)
    ResponseEntity<ApiError> handleVersionConflict(VersionConflictException e) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(new ApiError("VERSION_CONFLICT", e.getMessage(), e.getDetail()));
    }

    /** 입력 형식은 맞지만 업무 규칙(전이 표)에 없는 변경 (ADR-0014) */
    @ExceptionHandler(InvalidTransitionException.class)
    ResponseEntity<ApiError> handleInvalidTransition(InvalidTransitionException e) {
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_CONTENT)
                .body(new ApiError("INVALID_TRANSITION", e.getMessage(), null));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ApiError> handleValidation(MethodArgumentNotValidException e) {
        var fields = e.getBindingResult().getFieldErrors().stream()
                .map(f -> f.getField() + ": " + f.getDefaultMessage())
                .toList();
        return ResponseEntity.badRequest()
                .body(new ApiError("VALIDATION_FAILED", "입력 값을 확인하세요", fields));
    }
}
