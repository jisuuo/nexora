package com.nexora.record;

import com.nexora.common.BadRequestException;
import com.nexora.common.ConflictException;
import java.util.List;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WorkTypeService {

    private final WorkTypeRepository types;

    public WorkTypeService(WorkTypeRepository types) {
        this.types = types;
    }

    @Transactional(readOnly = true)
    public List<WorkType> list() {
        return types.findAllByOrderByIdAsc();
    }

    /** 작업 타입 추가. 이름이 이미 있으면 409 DUPLICATE_NAME (프로젝트 등록과 같은 두 겹 방어) */
    @Transactional
    public WorkType add(String name) {
        // 1차(WAS): 대부분의 중복은 여기서 막는다
        if (types.existsByName(name)) {
            throw duplicateName(name);
        }
        try {
            return types.saveAndFlush(new WorkType(name));
        } catch (DataIntegrityViolationException e) {
            // 최후(DB): 동시에 들어와 둘 다 1차를 통과한 경우. UNIQUE가 막은 것을 500이 아니라 409로
            throw duplicateName(name);
        }
    }

    /** 이력 작성(T4)이 작업 타입을 확인하는 입구. 없는 번호면 400 (입력 값이 잘못된 것) */
    @Transactional(readOnly = true)
    public WorkType get(Long id) {
        return types.findById(id)
                .orElseThrow(() -> new BadRequestException("없는 작업 타입입니다: " + id));
    }

    private static ConflictException duplicateName(String name) {
        return new ConflictException("DUPLICATE_NAME", "이미 있는 작업 타입입니다: " + name);
    }
}
