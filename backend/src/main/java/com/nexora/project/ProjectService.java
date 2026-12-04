package com.nexora.project;

import com.nexora.common.ConflictException;
import com.nexora.common.NotFoundException;
import java.util.List;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProjectService {

    private final ProjectRepository projects;

    public ProjectService(ProjectRepository projects) {
        this.projects = projects;
    }

    /** 프로젝트 등록. 이름이 이미 있으면 409 DUPLICATE_NAME (ADR-0012 결정 3) */
    @Transactional
    public Project register(String name) {
        // 1차 확인(WAS): 대부분의 중복은 여기서 친절한 메시지로 막는다.
        if (projects.existsByName(name)) {
            throw duplicateName(name);
        }
        try {
            // saveAndFlush: INSERT를 지금 바로 보내야 UNIQUE 위반을 이 자리에서 잡을 수 있다.
            return projects.saveAndFlush(new Project(name));
        } catch (DataIntegrityViolationException e) {
            // 최후 방어(DB): 같은 이름이 동시에 들어와 둘 다 1차 확인을 통과한 경우.
            // DB UNIQUE가 하나를 막았다. 500이 아니라 같은 409로 응답한다(ADR-0006).
            throw duplicateName(name);
        }
    }

    private static ConflictException duplicateName(String name) {
        return new ConflictException("DUPLICATE_NAME", "이미 있는 프로젝트 이름입니다: " + name);
    }

    @Transactional(readOnly = true)
    public List<Project> list() {
        return projects.findAll(Sort.by("name"));
    }

    /** 다른 업무(request, record)는 프로젝트 확인을 이 메서드로만 한다 (ADR-0009) */
    @Transactional(readOnly = true)
    public Project get(Long id) {
        return projects.findById(id)
                .orElseThrow(() -> new NotFoundException("프로젝트가 없습니다: " + id));
    }
}
