package com.nexora.record;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RequestRecordLinkRepository extends JpaRepository<RequestRecordLink, RequestRecordLink.Key> {

    List<RequestRecordLink> findByRecordIdOrderByRequestIdAsc(Long recordId);
}
