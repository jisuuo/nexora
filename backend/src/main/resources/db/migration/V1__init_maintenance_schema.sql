-- V1: 1주차 유지보수 이력 스키마
-- 근거: ADR-0003 (요청/이력 분리, N:M), ADR-0004 (상태 변경 이력 + 현재 상태), ADR-0005 (버전)

-- 프로젝트: 모든 요청과 이력이 속하는 경계
CREATE TABLE project (
    id          BIGSERIAL    PRIMARY KEY,
    name        VARCHAR(100) NOT NULL UNIQUE,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- 요청: 외부에서 들어온 사실. 원문은 고치지 않는다(ADR-0003)
CREATE TABLE maintenance_request (
    id           BIGSERIAL    PRIMARY KEY,
    project_id   BIGINT       NOT NULL REFERENCES project (id),
    channel      VARCHAR(20)  NOT NULL CHECK (channel IN ('MANUAL', 'EMAIL', 'MESSENGER')),
    -- 입구가 주는 고유 ID. 메일은 Message-ID, 수동 입력은 화면이 만든 멱등 키
    external_id  VARCHAR(200) NOT NULL,
    sender       VARCHAR(100) NOT NULL,
    raw_content  TEXT         NOT NULL,
    received_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    -- 같은 원문이 두 번 적재되지 않게 막는 최후 방어선(ADR-0003 중복 ①, ADR-0006 DB 책임)
    CONSTRAINT uq_request_channel_external UNIQUE (channel, external_id)
);
CREATE INDEX ix_request_project ON maintenance_request (project_id, received_at DESC);

-- 이력: 개발자의 해석과 판단(ADR-0003)
CREATE TABLE work_record (
    id              BIGSERIAL    PRIMARY KEY,
    project_id      BIGINT       NOT NULL REFERENCES project (id),
    work_type       VARCHAR(20)  NOT NULL CHECK (work_type IN ('BUG_FIX', 'NEW_FEATURE', 'REFACTORING', 'DATA_FIX', 'OTHER')),
    title           VARCHAR(200) NOT NULL,   -- 무엇을
    reason          TEXT,                    -- 왜
    approach        TEXT,                    -- 어떻게
    -- 현재 상태: 상태 변경 테이블과 같은 사실을 한 번 더 적는 의도된 비정규화(ADR-0004)
    current_status  VARCHAR(30)  NOT NULL CHECK (current_status IN
                        ('ANALYSIS', 'DEVELOPMENT', 'DEV_SERVER_DEPLOYED', 'CUSTOMER_REVIEW', 'PRODUCTION_DEPLOYED', 'ON_HOLD')),
    -- 낙관적 락 버전. 상태가 바뀔 때마다 +1 (ADR-0005)
    version         BIGINT       NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX ix_record_project ON work_record (project_id, updated_at DESC);

-- 요청–이력 연결: 화살표 하나가 한 줄(ADR-0003, N:M)
CREATE TABLE request_record_link (
    request_id  BIGINT NOT NULL REFERENCES maintenance_request (id),
    record_id   BIGINT NOT NULL REFERENCES work_record (id),
    -- 같은 연결이 두 번 저장되지 않게 막는 최후 방어선(ADR-0006 f)
    PRIMARY KEY (request_id, record_id)
);
CREATE INDEX ix_link_record ON request_record_link (record_id);

-- 상태 변경: 추가만 하고 고치지 않는다(ADR-0004)
CREATE TABLE status_change (
    id           BIGSERIAL    PRIMARY KEY,
    record_id    BIGINT       NOT NULL REFERENCES work_record (id),
    from_status  VARCHAR(30)  CHECK (from_status IN ('ANALYSIS', 'DEVELOPMENT', 'DEV_SERVER_DEPLOYED', 'CUSTOMER_REVIEW', 'PRODUCTION_DEPLOYED', 'ON_HOLD')),  -- 처음 생성 시에는 NULL
    to_status    VARCHAR(30)  NOT NULL CHECK (to_status IN ('ANALYSIS', 'DEVELOPMENT', 'DEV_SERVER_DEPLOYED', 'CUSTOMER_REVIEW', 'PRODUCTION_DEPLOYED', 'ON_HOLD')),
    memo         TEXT,                      -- 왜 바뀌었나 (예: 반려 사유)
    changed_by   VARCHAR(100) NOT NULL,     -- 변경 주체: 사용자 또는 에이전트(ADR-0005)
    changed_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX ix_status_change_record ON status_change (record_id, changed_at);

-- 추가만 허용: 지나간 사실을 덮어쓰지 않는다(ADR-0004). 앱 버그로 UPDATE/DELETE가 나가도 DB가 거부한다.
CREATE FUNCTION reject_status_change_mutation() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION '상태 변경 기록은 추가만 할 수 있습니다. 수정하거나 삭제할 수 없습니다.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_status_change_append_only
    BEFORE UPDATE OR DELETE ON status_change
    FOR EACH ROW EXECUTE FUNCTION reject_status_change_mutation();

-- TRUNCATE(테이블째 비우기)는 줄 단위 트리거를 거치지 않으므로 따로 막는다
CREATE TRIGGER trg_status_change_no_truncate
    BEFORE TRUNCATE ON status_change
    FOR EACH STATEMENT EXECUTE FUNCTION reject_status_change_mutation();

-- 요청 원문도 수정 불가(ADR-0003)
CREATE FUNCTION reject_request_mutation() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION '요청 원문은 수정할 수 없습니다.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_request_immutable
    BEFORE UPDATE ON maintenance_request
    FOR EACH ROW EXECUTE FUNCTION reject_request_mutation();

-- 앱 계정(nexora_app) 권한: 필요한 것만 준다 (ADR-0011)
-- 계정 자체는 db/init/01-create-app-user.sh가 만든다.
-- 삭제(DELETE), TRUNCATE, 테이블·트리거 변경 권한은 주지 않는다.
-- 새 테이블을 만들면 여기처럼 GRANT를 함께 적어야 한다(빠뜨리면 WAS에서 permission denied).
GRANT SELECT, INSERT ON project, maintenance_request, request_record_link, status_change TO nexora_app;
GRANT SELECT, INSERT ON work_record TO nexora_app;
-- 이력은 상태 변경(현재 상태, 버전, 수정 시각)만 고칠 수 있다 (ADR-0004, ADR-0005)
GRANT UPDATE (current_status, version, updated_at) ON work_record TO nexora_app;
-- BIGSERIAL 번호를 받기 위한 권한
GRANT USAGE ON SEQUENCE project_id_seq, maintenance_request_id_seq, work_record_id_seq, status_change_id_seq TO nexora_app;
