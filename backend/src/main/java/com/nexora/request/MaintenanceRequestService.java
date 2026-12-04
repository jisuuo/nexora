package com.nexora.request;

import com.nexora.common.BadRequestException;
import com.nexora.project.ProjectService;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MaintenanceRequestService {

    private final MaintenanceRequestRepository requests;
    private final ProjectService projects;

    public MaintenanceRequestService(MaintenanceRequestRepository requests, ProjectService projects) {
        this.requests = requests;
        this.projects = projects;
    }

    /** 접수 결과: 새로 저장했는지, 이미 있던 것을 돌려줬는지 */
    public record ReceiveResult(MaintenanceRequest request, boolean created) {
    }

    /**
     * 요청 접수. 같은 원문이 다시 오면 새로 만들지 않고 기존 것을 돌려준다(멱등, ADR-0012 결정 1·2).
     * 수동 입력은 화면이 폼을 열 때 만든 키(externalId)를 보낸다. 저장 버튼을 두 번 눌러도 키가 같다.
     *
     * 일부러 @Transactional을 붙이지 않았다. PostgreSQL은 제약 위반이 난 트랜잭션 안에서는
     * 더 이상 조회도 할 수 없다. 그래서 저장(saveAndFlush)은 그것만의 짧은 트랜잭션으로 실행하고,
     * 실패하면 새 트랜잭션에서 다시 조회한다.
     */
    public ReceiveResult receive(Long projectId, RequestChannel channel, String externalId, String sender, String rawContent) {
        projects.get(projectId); // 없는 프로젝트면 404

        var existing = requests.findByChannelAndExternalId(channel, externalId);
        if (existing.isPresent()) {
            return new ReceiveResult(existing.get(), false);
        }
        try {
            var saved = requests.saveAndFlush(new MaintenanceRequest(projectId, channel, externalId, sender, rawContent));
            return new ReceiveResult(saved, true);
        } catch (DataIntegrityViolationException e) {
            // 위의 조회와 저장 사이에 같은 요청이 먼저 저장됨(경쟁). DB UNIQUE가 막았으니 그것을 돌려준다(ADR-0006 최후 방어).
            var winner = requests.findByChannelAndExternalId(channel, externalId).orElseThrow(() -> e);
            return new ReceiveResult(winner, false);
        }
    }

    /**
     * 이력에 연결할 요청들을 확인하고 돌려준다. 이력 업무(record)가 부르는 입구다(다른 업무의 Repository는 직접 쓰지 않는다, ADR-0009).
     * 하나라도 없거나 다른 프로젝트의 요청이면 400. (DB의 FK는 "프로젝트가 같은지"까지는 확인하지 못한다 — ADR-0014)
     * 번호는 중복 없이 받는다(Set). 돌려주는 순서는 번호가 작은 것이 먼저다.
     */
    @Transactional(readOnly = true)
    public List<MaintenanceRequest> getAllInProject(Long projectId, Set<Long> ids) {
        var found = requests.findAllById(ids);
        var inProject = found.stream()
                .filter(r -> r.getProjectId().equals(projectId))
                .sorted(Comparator.comparing(MaintenanceRequest::getId))
                .toList();
        if (inProject.size() != ids.size()) {
            throw new BadRequestException("이 프로젝트의 요청이 아니거나 없는 요청 번호가 있습니다: " + ids);
        }
        return inProject;
    }

    @Transactional(readOnly = true)
    public List<MaintenanceRequest> listByProject(Long projectId) {
        projects.get(projectId);
        return requests.findByProjectIdOrderByReceivedAtDesc(projectId);
    }
}
