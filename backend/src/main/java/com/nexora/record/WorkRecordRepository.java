package com.nexora.record;

import java.time.Instant;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface WorkRecordRepository extends JpaRepository<WorkRecord, Long> {

    /** 최근에 바뀐 이력이 위로. 작업 타입 이름을 함께 가져온다(한 번의 조회로) */
    @Query("select r from WorkRecord r join fetch r.workType "
            + "where r.projectId = :projectId order by r.updatedAt desc, r.id desc")
    List<WorkRecord> findByProject(@Param("projectId") Long projectId);

    /**
     * 상태 변경의 핵심 한 문장 (ADR-0005, ADR-0014 결정 7).
     * 버전 확인과 변경을 UPDATE 하나로 한다. 그 사이에 다른 요청이 끼어들 틈이 없다.
     * 바뀐 행이 0개면 버전이 달라진 것이다(충돌). 호출한 쪽이 롤백하고 409로 답한다.
     *
     * 엔티티를 고쳐서 저장하지 않고 이 문장을 직접 쓰는 이유: Hibernate는 모든 칸을 UPDATE하지만
     * 앱 계정은 current_status, version, updated_at만 고칠 수 있다(ADR-0011). 고칠 칸만 적는다.
     *
     * flushAutomatically: 이 문장 전에 밀린 변경이 있으면 먼저 내보낸다.
     * clearAutomatically: 이미 읽어 둔 엔티티에는 옛 값이 남아 있으므로 비워서, 다시 읽으면 DB의 새 값이 보이게 한다.
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update WorkRecord r set r.currentStatus = :to, r.version = r.version + 1, r.updatedAt = :now "
            + "where r.id = :id and r.version = :version")
    int changeStatusIfVersionMatches(@Param("id") Long id, @Param("version") long version,
                                     @Param("to") WorkStatus to, @Param("now") Instant now);
}
