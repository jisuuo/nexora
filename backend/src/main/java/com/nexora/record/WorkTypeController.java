package com.nexora.record;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** 작업 타입: 화면의 선택 상자와 "타입 추가" 버튼이 쓴다 (ADR-0013). 이름 변경·삭제 API는 없다 (결정 4) */
@RestController
@RequestMapping("/api/work-types")
public class WorkTypeController {

    private final WorkTypeService service;

    public WorkTypeController(WorkTypeService service) {
        this.service = service;
    }

    /** 들어오는 값(봉투): 추가할 작업 타입 이름 */
    public record AddWorkTypeCommand(@NotBlank @Size(max = 50) String name) {
    }

    /** 나가는 값(봉투) */
    public record WorkTypeResponse(Long id, String name) {
        static WorkTypeResponse from(WorkType t) {
            return new WorkTypeResponse(t.getId(), t.getName());
        }
    }

    @GetMapping
    public List<WorkTypeResponse> list() {
        return service.list().stream().map(WorkTypeResponse::from).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public WorkTypeResponse add(@Valid @RequestBody AddWorkTypeCommand body) {
        return WorkTypeResponse.from(service.add(body.name().strip()));
    }
}
