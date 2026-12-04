package com.nexora.record;

import static com.nexora.record.WorkStatus.ANALYSIS;
import static com.nexora.record.WorkStatus.CUSTOMER_REVIEW;
import static com.nexora.record.WorkStatus.DEVELOPMENT;
import static com.nexora.record.WorkStatus.DEV_SERVER_DEPLOYED;
import static com.nexora.record.WorkStatus.ON_HOLD;
import static com.nexora.record.WorkStatus.PRODUCTION_DEPLOYED;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.Arrays;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** 상태 전이 규칙 표 (ADR-0004, ADR-0013, ADR-0014). DB도 Spring도 필요 없는 순수 규칙 테스트 */
class WorkStatusTest {

    @Test
    @DisplayName("[정상] 정해진 흐름(분석→개발→개발서버 반영→고객 검수→운영 배포)은 한 단계씩 갈 수 있다")
    void mainFlow() {
        assertThat(ANALYSIS.canChangeTo(DEVELOPMENT)).isTrue();
        assertThat(DEVELOPMENT.canChangeTo(DEV_SERVER_DEPLOYED)).isTrue();
        assertThat(DEV_SERVER_DEPLOYED.canChangeTo(CUSTOMER_REVIEW)).isTrue();
        assertThat(CUSTOMER_REVIEW.canChangeTo(PRODUCTION_DEPLOYED)).isTrue();
    }

    @Test
    @DisplayName("[정상] 분석·개발에서는 운영 배포로 바로 갈 수 있다 (간단한 수정, ADR-0013)")
    void directToProduction() {
        assertThat(ANALYSIS.canChangeTo(PRODUCTION_DEPLOYED)).isTrue();
        assertThat(DEVELOPMENT.canChangeTo(PRODUCTION_DEPLOYED)).isTrue();
        // 개발서버 반영 단계에서는 고객 검수를 거쳐야 한다 (바로 운영으로 가는 길이 없다)
        assertThat(DEV_SERVER_DEPLOYED.canChangeTo(PRODUCTION_DEPLOYED)).isFalse();
    }

    @Test
    @DisplayName("[정상] 고객 검수에서 개발로(반려), 개발서버 반영에서 개발로(내부 확인 중 버그) 돌아갈 수 있다")
    void backToDevelopment() {
        assertThat(CUSTOMER_REVIEW.canChangeTo(DEVELOPMENT)).isTrue();
        assertThat(DEV_SERVER_DEPLOYED.canChangeTo(DEVELOPMENT)).isTrue(); // ADR-0014 결정 4
    }

    @Test
    @DisplayName("[정상/거부] 운영 배포를 뺀 모든 상태에서 보류로 갈 수 있고, 보류에서는 운영 배포를 뺀 진행 상태로만 돌아간다")
    void onHold() {
        // 보류로 가는 길: 운영 배포(끝 상태)와 보류 자신을 뺀 모든 상태
        assertThat(Arrays.stream(WorkStatus.values()).filter(s -> s.canChangeTo(ON_HOLD)))
                .containsExactlyInAnyOrder(ANALYSIS, DEVELOPMENT, DEV_SERVER_DEPLOYED, CUSTOMER_REVIEW);
        // 보류에서 돌아가는 길 (ADR-0014 결정 3)
        assertThat(Arrays.stream(WorkStatus.values()).filter(ON_HOLD::canChangeTo))
                .containsExactlyInAnyOrder(ANALYSIS, DEVELOPMENT, DEV_SERVER_DEPLOYED, CUSTOMER_REVIEW);
    }

    @Test
    @DisplayName("[경계] 운영 배포에서는 어디로도 갈 수 없다 (끝 상태)")
    void productionDeployedIsFinal() {
        assertThat(Arrays.stream(WorkStatus.values()).filter(PRODUCTION_DEPLOYED::canChangeTo)).isEmpty();
    }

    @Test
    @DisplayName("[거부] 건너뛰기, 거꾸로 가기, 같은 상태로의 변경은 안 된다")
    void skipBackwardAndSame() {
        // 건너뛰기
        assertThat(ANALYSIS.canChangeTo(DEV_SERVER_DEPLOYED)).isFalse();
        assertThat(ANALYSIS.canChangeTo(CUSTOMER_REVIEW)).isFalse();
        assertThat(DEVELOPMENT.canChangeTo(CUSTOMER_REVIEW)).isFalse();
        // 거꾸로 (개발로 돌아가는 것 말고는 되돌아갈 수 없다)
        assertThat(DEVELOPMENT.canChangeTo(ANALYSIS)).isFalse();
        assertThat(CUSTOMER_REVIEW.canChangeTo(DEV_SERVER_DEPLOYED)).isFalse();
        assertThat(CUSTOMER_REVIEW.canChangeTo(ANALYSIS)).isFalse();
        // 같은 상태
        for (WorkStatus s : WorkStatus.values()) {
            assertThat(s.canChangeTo(s)).as("%s -> %s", s, s).isFalse();
        }
    }

    @Test
    @DisplayName("[정상/거부] 메모가 꼭 필요한 변경은 반려(고객 검수→개발)와 보류로 가는 변경뿐이다 (ADR-0014 결정 2)")
    void memoRequired() {
        // 필수: 반려, 그리고 보류로 가는 모든 변경
        assertThat(CUSTOMER_REVIEW.requiresMemoTo(DEVELOPMENT)).isTrue();
        assertThat(ANALYSIS.requiresMemoTo(ON_HOLD)).isTrue();
        assertThat(DEVELOPMENT.requiresMemoTo(ON_HOLD)).isTrue();
        assertThat(DEV_SERVER_DEPLOYED.requiresMemoTo(ON_HOLD)).isTrue();
        assertThat(CUSTOMER_REVIEW.requiresMemoTo(ON_HOLD)).isTrue();
        // 선택: 그 밖의 변경 (예: 개발 착수, 개발서버 반영에서 개발로, 보류에서 복귀)
        assertThat(ANALYSIS.requiresMemoTo(DEVELOPMENT)).isFalse();
        assertThat(DEV_SERVER_DEPLOYED.requiresMemoTo(DEVELOPMENT)).isFalse();
        assertThat(CUSTOMER_REVIEW.requiresMemoTo(PRODUCTION_DEPLOYED)).isFalse();
        assertThat(ON_HOLD.requiresMemoTo(DEVELOPMENT)).isFalse();
    }

    @Test
    @DisplayName("[정상] 갈 수 있는 상태 목록은 선언 순서이고, 전이 표(canChangeTo)와 항상 같다")
    void nextStatuses() {
        assertThat(ANALYSIS.nextStatuses()).containsExactly(DEVELOPMENT, PRODUCTION_DEPLOYED, ON_HOLD);
        assertThat(CUSTOMER_REVIEW.nextStatuses()).containsExactly(DEVELOPMENT, PRODUCTION_DEPLOYED, ON_HOLD);
        assertThat(ON_HOLD.nextStatuses()).containsExactly(ANALYSIS, DEVELOPMENT, DEV_SERVER_DEPLOYED, CUSTOMER_REVIEW);
        // 규칙이 두 군데로 갈라지지 않았는지: 모든 상태에서 목록 = canChangeTo가 참인 상태 (선언 순서)
        for (WorkStatus from : WorkStatus.values()) {
            assertThat(from.nextStatuses())
                    .as("%s 에서 갈 수 있는 상태", from)
                    .containsExactlyElementsOf(Arrays.stream(WorkStatus.values()).filter(from::canChangeTo).toList());
        }
    }

    @Test
    @DisplayName("[경계] 운영 배포에서 갈 수 있는 상태 목록은 비어 있다 (끝 상태)")
    void nextStatusesOfProductionDeployedIsEmpty() {
        assertThat(PRODUCTION_DEPLOYED.nextStatuses()).isEmpty();
    }
}
