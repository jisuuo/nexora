package com.nexora.common;

import static org.assertj.core.api.Assertions.assertThat;

import com.nexora.support.ApiTestBase;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** 없는 API 주소의 404도 다른 오류와 같은 JSON 모양이다 (ADR-0015 결정 2, ADR-0016 결정 1) */
class UnknownApiPathTest extends ApiTestBase {

    @Test
    @DisplayName("[거부] 없는 API 주소는 NOT_FOUND JSON 404 (Spring 기본 오류 모양이 아니다)")
    void unknownApiPath() {
        var res = get("/api/no-such-path");

        assertThat(res.getStatusCode().value()).isEqualTo(404);
        assertThat(res.getBody()).containsOnlyKeys("code", "message", "detail")
                .containsEntry("code", "NOT_FOUND")
                .containsEntry("detail", null);
        assertThat(res.getBody().get("message")).isNotNull();
    }
}
