package com.nexora.record;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StatusChangeRepository extends JpaRepository<StatusChange, Long> {

    /** 시간순(오래된 것이 먼저). 시각이 같으면 먼저 들어간 줄이 먼저 */
    List<StatusChange> findByRecordIdOrderByChangedAtAscIdAsc(Long recordId);

    /** 가장 최근 변경 한 줄: 충돌 응답의 "마지막 변경 시각·주체" */
    Optional<StatusChange> findFirstByRecordIdOrderByChangedAtDescIdDesc(Long recordId);
}
