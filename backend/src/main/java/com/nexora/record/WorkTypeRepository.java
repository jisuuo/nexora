package com.nexora.record;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkTypeRepository extends JpaRepository<WorkType, Long> {

    boolean existsByName(String name);

    /** 넣은 순서(id)대로. 기본 8개가 먼저, 화면에서 추가한 것이 뒤에 온다 */
    List<WorkType> findAllByOrderByIdAsc();
}
