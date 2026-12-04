package com.nexora.project;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/projects")
public class ProjectController {

    private final ProjectService service;

    public ProjectController(ProjectService service) {
        this.service = service;
    }

    /** 들어오는 값(봉투): 화면이 보낸 JSON을 담는다. 이름 규칙은 docs/glossary.md */
    public record RegisterProjectCommand(@NotBlank @Size(max = 100) String name) {
    }

    public record ProjectResponse(Long id, String name, Instant createdAt) {
        static ProjectResponse from(Project p) {
            return new ProjectResponse(p.getId(), p.getName(), p.getCreatedAt());
        }
    }

    @GetMapping
    public List<ProjectResponse> list() {
        return service.list().stream().map(ProjectResponse::from).toList();
    }

    @GetMapping("/{id}")
    public ProjectResponse get(@PathVariable Long id) {
        return ProjectResponse.from(service.get(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ProjectResponse register(@Valid @RequestBody RegisterProjectCommand body) {
        return ProjectResponse.from(service.register(body.name().strip()));
    }
}
