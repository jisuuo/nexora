package com.nexora.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/projects/{projectId}/requests")
public class MaintenanceRequestController {

    private final MaintenanceRequestService service;

    public MaintenanceRequestController(MaintenanceRequestService service) {
        this.service = service;
    }

    /** 들어오는 값(봉투): 수동 입력 JSON. idempotencyKey는 화면이 폼을 열 때 만든 UUID다 (ADR-0012 결정 1). */
    public record ReceiveManualCommand(
            @NotBlank @Size(max = 200) String idempotencyKey,
            @NotBlank @Size(max = 100) String sender,
            @NotBlank String rawContent) {
    }

    public record RequestResponse(Long id, Long projectId, RequestChannel channel, String sender,
                                  String rawContent, Instant receivedAt) {
        public static RequestResponse from(MaintenanceRequest r) {
            return new RequestResponse(r.getId(), r.getProjectId(), r.getChannel(), r.getSender(),
                    r.getRawContent(), r.getReceivedAt());
        }
    }

    @GetMapping
    public List<RequestResponse> list(@PathVariable Long projectId) {
        return service.listByProject(projectId).stream().map(RequestResponse::from).toList();
    }

    /** 새로 만들었으면 201, 이미 있던 요청이면 200 (중복 제출, ADR-0012 결정 2) */
    @PostMapping
    public ResponseEntity<RequestResponse> receiveManual(@PathVariable Long projectId,
                                                         @Valid @RequestBody ReceiveManualCommand body) {
        var result = service.receive(projectId, RequestChannel.MANUAL, body.idempotencyKey(),
                body.sender().strip(), body.rawContent());
        var status = result.created() ? HttpStatus.CREATED : HttpStatus.OK;
        return ResponseEntity.status(status).body(RequestResponse.from(result.request()));
    }
}
