package com.nexora.record;

import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 이력의 상태 6개와 전이 규칙 표 (ADR-0004, ADR-0013, ADR-0014).
 * 규칙은 WAS가 검사한다(ADR-0006). 표를 바꾸려면 아래 TRANSITIONS만 고치면 된다.
 */
public enum WorkStatus {
    ANALYSIS,              // 분석
    DEVELOPMENT,           // 개발
    DEV_SERVER_DEPLOYED,   // 개발서버 반영
    CUSTOMER_REVIEW,       // 고객 검수
    PRODUCTION_DEPLOYED,   // 운영 배포 (끝 상태)
    ON_HOLD;               // 보류

    /** 지금 상태 → 갈 수 있는 상태. 같은 상태로의 변경은 어디에도 없다 */
    private static final Map<WorkStatus, Set<WorkStatus>> TRANSITIONS = Map.of(
            ANALYSIS, EnumSet.of(DEVELOPMENT, PRODUCTION_DEPLOYED, ON_HOLD),
            DEVELOPMENT, EnumSet.of(DEV_SERVER_DEPLOYED, PRODUCTION_DEPLOYED, ON_HOLD),
            // 개발서버 반영 → 개발: 고객 검수 전에 우리가 버그를 찾은 경우 (ADR-0014 결정 4)
            DEV_SERVER_DEPLOYED, EnumSet.of(CUSTOMER_REVIEW, DEVELOPMENT, ON_HOLD),
            // 고객 검수 → 개발: 반려
            CUSTOMER_REVIEW, EnumSet.of(PRODUCTION_DEPLOYED, DEVELOPMENT, ON_HOLD),
            // 보류에서는 운영 배포로 바로 갈 수 없다. 한 단계를 거쳐 확인한다 (ADR-0014 결정 3)
            ON_HOLD, EnumSet.of(ANALYSIS, DEVELOPMENT, DEV_SERVER_DEPLOYED, CUSTOMER_REVIEW),
            PRODUCTION_DEPLOYED, EnumSet.noneOf(WorkStatus.class));

    public boolean canChangeTo(WorkStatus to) {
        return TRANSITIONS.get(this).contains(to);
    }

    /** 지금 상태에서 갈 수 있는 상태 전부(선언 순서). 화면이 버튼을 그릴 때 쓴다. 규칙은 canChangeTo와 같은 표 하나다 */
    public List<WorkStatus> nextStatuses() {
        return List.copyOf(TRANSITIONS.get(this)); // EnumSet은 선언 순서로 나온다
    }

    /** 메모(왜 바뀌었나)가 꼭 있어야 하는 변경: 반려(고객 검수 → 개발)와 보류로 가는 변경 (ADR-0014 결정 2) */
    public boolean requiresMemoTo(WorkStatus to) {
        return to == ON_HOLD || (this == CUSTOMER_REVIEW && to == DEVELOPMENT);
    }
}
