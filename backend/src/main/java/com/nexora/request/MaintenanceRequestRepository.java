package com.nexora.request;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MaintenanceRequestRepository extends JpaRepository<MaintenanceRequest, Long> {

    Optional<MaintenanceRequest> findByChannelAndExternalId(RequestChannel channel, String externalId);

    List<MaintenanceRequest> findByProjectIdOrderByReceivedAtDesc(Long projectId);
}
