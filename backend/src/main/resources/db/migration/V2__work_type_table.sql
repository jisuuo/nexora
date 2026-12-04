-- V2: 작업 타입을 고정 목록(CHECK)에서 테이블로 바꾼다 (ADR-0013 결정 2, 4)
-- 이유(지수): 문의 응대, 설정 변경, 배포 등 업무에 따라 타입이 계속 늘어나므로 화면에서 추가할 수 있어야 한다.
-- V1은 이미 merge되어 고치지 않는다. 바꾸는 내용은 이 파일에만 적는다.

CREATE TABLE work_type (
    id          BIGSERIAL    PRIMARY KEY,
    name        VARCHAR(50)  NOT NULL UNIQUE,   -- 같은 이름은 한 번만 (WAS 확인 + 이 제약이 최후 방어)
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- 기본 8개. 목록은 id 순서로 보여 주므로 넣는 순서가 화면 순서다.
INSERT INTO work_type (name) VALUES
    ('버그 수정'), ('신규 개발'), ('리팩터링'), ('데이터 수정'),
    ('문의 응대'), ('설정 변경'), ('배포'), ('기타');

-- 이력의 작업 타입: 글자 + CHECK → 번호 + FK
ALTER TABLE work_record ADD COLUMN work_type_id BIGINT REFERENCES work_type (id);

-- 이미 있는 이력이 있다면 옛 코드를 새 번호로 옮긴다 (지금은 0건이지만 다른 DB에서도 안전하게)
UPDATE work_record r
   SET work_type_id = t.id
  FROM work_type t
 WHERE t.name = CASE r.work_type
                    WHEN 'BUG_FIX'     THEN '버그 수정'
                    WHEN 'NEW_FEATURE' THEN '신규 개발'
                    WHEN 'REFACTORING' THEN '리팩터링'
                    WHEN 'DATA_FIX'    THEN '데이터 수정'
                    ELSE '기타'
                END;

ALTER TABLE work_record ALTER COLUMN work_type_id SET NOT NULL;
ALTER TABLE work_record DROP COLUMN work_type;          -- CHECK 제약도 함께 사라진다
CREATE INDEX ix_record_work_type ON work_record (work_type_id);

-- 앱 계정: 읽기와 추가만. 이름 바꾸기·삭제는 주지 않는다 (ADR-0013 결정 4)
-- 이유: 이름을 바꾸면 이미 쓴 이력의 분류까지 함께 바뀐다. 지나간 사실을 덮어쓰지 않는다.
GRANT SELECT, INSERT ON work_type TO nexora_app;
GRANT USAGE ON SEQUENCE work_type_id_seq TO nexora_app;
