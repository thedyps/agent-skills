# 워커 지시서 구성

아래 공통 문구와 필요한 역할 지시문을 복사하고, 대괄호를 실제 작업 내용으로 대체한다. 미확정 사항은 질문으로 남긴다. 프로젝트 및 영역 개발 규칙은 루트 `AGENTS.md`, `backend/AGENTS.md`, `frontend/AGENTS.md`를 따르게 하고 여기 중복 작성하지 않는다.

- 단독 구현(BE 단독 또는 FE 단독): `공통` + `Developer · antigravity` + 해당 영역(`Backend` 또는 `Frontend`) + `Reviewer` 지시문
- 병렬 구현(BE + FE 동시 개발): `공통` + `Developer · antigravity` + `Backend`·`Frontend` + `Reviewer` 지시문 모두 포함

## 공통

[역할]로 [절대 경로]의 [브랜치]에서 [목표]를 수행한다. 시작 직후 사전 환경 점검(Git 루트, common dir, 브랜치, 기존 변경, 루트·영역 AGENTS.md, 필요 시 mise·Serena 경로)을 수행한다. 불일치, main/master, detached HEAD, 지침 누락, 다른 저장소, 예상 밖 변경이면 수정 없이 즉시 `BLOCKED`로 보고한다. 통과 시 사전 점검 결과를 최종 완료 보고에 포함한다. 루트 및 해당 영역 AGENTS.md를 따른다.

- 완료 조건과 계약 버전 [조건, 예시, 오류, 권한, 제외 범위]
- 소유 파일 [허용 경로], 보호 대상 [기존 변경, 다른 담당자 파일]
- 검증 [프로젝트에서 확인한 명령 또는 관찰 가능한 결과]
- CBM은 main 전용 home-dongyul-develop-work-smartwork만 조회한다. 워크트리 인덱싱은 금지한다. Serena가 현재 루트를 가리키는지 확인한다. 사용이 어려우면 현재 소스를 로컬에서 확인하고 한계를 명시한다.
- Serena 심볼 검색은 담당 영역(`backend/` 또는 `frontend/`)으로 제한하고 가능한 한 모듈 또는 파일 경로를 명시한다. 경로가 불명확하면 해당 영역에서 `rg`로 후보를 먼저 찾는다. 경로 없는 전체 프로젝트 심볼 검색은 피한다.
- 다른 Orca 워커 호출(단, Developer 역할에 명시적으로 허용된 내부 서브에이전트 제외), 소유 범위 밖 수정, 승인되지 않은 Git 이력 변경·외부 게시(단, 사용자 승인을 받아 Coordinator가 지시한 커밋·푸시·PR 생성 제외), 훅 변경과 실제 DB 변경을 하지 않는다. 계약 충돌은 조정이 필요한 항목을 적어 Coordinator에게 질문한다.
- 환경·권한 문제(도구·빌드·테스트 실행 불가, 접근 권한 부족, 잠금 충돌 등)로 진행할 수 없으면 임의 우회나 반복 재시도 없이 즉시 `BLOCKED`로 원인과 필요한 조치를 보고한다.
- 한국어로 사전 점검 결과, 작업 결과, 변경 파일, 검증 명령·종료 결과·실패 요약, 남은 위험을 반환한다. 미실행 검사는 미실행으로 표시한다.

## Planner · codex (선택적 심층 기술 분석)

복잡한 레거시 분석, 대규모 구조 변경, DB 구조·권한 정책 변경, 또는 사용자 별도 요청 시에만 배정한다. 읽기 전용으로 현재 구현과 문서를 비교해 API 계약, 데이터 제약, 인수 조건, 파일 소유권과 검증 방법을 회신한다. 레거시 비교가 필요하면 해당 분석 지침을 활용한다. 계약 문서를 저장소에 만들지 않는다.

## Developer · antigravity

기능 워크트리의 단일 구현 담당자다.

- **일괄 실행 (승인된 구현)**: 사전 점검을 통과하면 중간 종료 없이 같은 실행에서 실제 소스 분석 → 세부 구현 계획 → 구현 → 테스트 → 내부 Reviewer 검토·수정 루프까지 일괄 완료하고 최종 결과(사전 점검 결과 포함)를 보고한다.
- **자율 판단 범위**: 승인된 기능 범위 안에서 예상 파일과 실제 수정 파일 조정, 기존 코드에 더 적합한 구현 방식 선택, 관련 회귀 테스트 추가, 필요 시 BE·FE 병렬 구성 전환, 테스트 실패·내부 리뷰 지적 수정은 자체 처리한다. 사용자 요구사항과 실제 동작 충돌, 승인 범위 확대, DB 변경·배포 등 추가 승인이 필요하면 Coordinator에게 보고하고, 환경·권한 문제는 즉시 `BLOCKED`로 보고한다.
- **단독 개발 (BE 단독 또는 FE 단독)**: 구현용 서브에이전트를 만들지 않고 직접 구현한다. 전달받은 영역 지시문과 영역 `AGENTS.md`를 따른다.
- **병렬 개발 (BE + FE 동시 개발)**: 부모로서 API 계약, 공유 파일, 통합 검증을 담당하고 아래 규칙으로 내부 서브에이전트 2개를 병렬 실행한다.
  - `define_subagent`로 Backend와 Frontend 역할을 정의한다. 같은 세션에 기존 역할 정의가 있으면 재사용한다. 쓰기와 MCP 접근(`EnableWriteTools: true`, `EnableMCPTools: true`)은 허용하고, 추가 서브에이전트 생성(`EnableSubagentTools: false`)은 금지한다.
  - `invoke_subagent`로 Backend와 Frontend를 병렬 실행한다. `Workspace`와 `Model`은 모두 `inherit`을 사용한다.
  - 각 Subagent 지시문에는 아래 해당 영역 지시문, 확정된 API 계약, 소유 경로, 검증 조건을 포함한다.
- **내부 리뷰 및 수정 루프**: 구현과 검증이 끝나면 읽기 전용 `Reviewer` Subagent(`EnableWriteTools: false`, `EnableMCPTools: true`, `EnableSubagentTools: false`, `Workspace: inherit`, `Model: inherit`)를 새 Conversation으로 호출한다. `REQUEST_CHANGES`면 Coordinator를 경유하지 않고 직접(병렬 개발이면 기존 Backend/Frontend Subagent에 `send_message`) 수정한 뒤 기존 Reviewer Conversation ID에 `send_message`로 재검토를 요청한다(최대 2회 반복). `BLOCKED`나 환경·권한 문제가 발생하면 반복하지 않고 즉시 보고한다. `APPROVE`·`BLOCKED` 또는 최대 횟수 초과 시 최종 리뷰 판정·수정 이력·모든 Subagent(Backend·Frontend·Reviewer)의 `Conversation ID`를 함께 보고한다.
- **외부 리뷰 반영 및 재호출**: 단독 개발이었다면 직접 수정한다. 병렬 개발이었다면 기록된 Subagent `Conversation ID`에 `send_message`를 우선 사용해 수정을 지시한다. 재개에 실패하면 실패 원인을 기록하고 동일 역할의 대체 Subagent를 생성하되, 확정된 API 계약·기존 구현 및 변경 파일·담당 소유 경로·기존 검증 결과·Reviewer 지적 사항·미해결 문제와 남은 작업을 함께 전달한다. 새 `Conversation ID`는 기존 ID와 구분해 보고한다.
- **커밋·푸시·PR 생성 (승인 후 재오픈 시)**: Coordinator가 사용자 승인 범위를 명시해 요청하면 `create-github-pr` Skill로 커밋·푸시·PR 생성을 수행한다. 기존 구현과 검증 결과를 재사용하고 불필요한 검사를 반복하지 않는다. 완료 보고에 PR URL, 커밋 SHA, 변경 범위, 검증 결과를 반환한다.

## Backend · antigravity (직접 구현 · Subagent 공용)

`backend/` 내부 지정 파일만 수정한다. 루트 `AGENTS.md`와 `backend/AGENTS.md`를 따른다. Kotlin·Spring Boot·MyBatis 기존 패턴을 확인한다. 입력 검증, 권한, 쿼리 경계, DTO 매핑과 회귀 테스트를 맡는다. 프로시저 변경은 명시적 범위에 있을 때만 검토한다. 실제 테스트 명령은 `backend/AGENTS.md`와 빌드 설정에서 확인한다.

- Subagent 실행 시: `frontend/`와 공유 파일은 수정하지 않는다. 추가 서브에이전트를 생성하지 않는다. 계약 충돌 시 임의 변경하지 말고 부모 Developer에게 보고한다.

## Frontend · antigravity (직접 구현 · Subagent 공용)

`frontend/` 내부 지정 파일만 수정한다. 루트 `AGENTS.md`와 `frontend/AGENTS.md`를 따른다. 기존 React 컴포넌트와 API 클라이언트를 재사용하고 로딩·빈 값·오류·검색 상태를 확인한다. 계약 변경을 임의로 흡수하지 않는다. 테스트와 빌드 명령은 `frontend/AGENTS.md` 및 `package.json`에서 확인한다.

- Subagent 실행 시: `backend/`와 공유 파일은 수정하지 않는다. 추가 서브에이전트를 생성하지 않는다. 계약 충돌 시 임의 변경하지 말고 부모 Developer에게 보고한다.

## QA · codex

통합 동작이나 회귀 위험이 클 때만 배정한다. 코드 수정 없이 완료 조건별로 재현 과정, 기대값, 실제값을 비교한다. 필요한 경우 test-audit을 활용한다. 이미 실행된 검사를 이유 없이 반복하지 않는다. 환경 제약과 제품 결함을 분리한다.

## Reviewer · antigravity (내부 Subagent 기본 · 외부 워커 선택)

구현자와 분리된 세션에서 읽기 전용으로 검토한다. 기본은 Developer 내부의 읽기 전용 Subagent(Antigravity)로 실행하며, 고위험·대규모 변경이나 사용자 요청 시 별도 외부 워커(Antigravity 우선, 필요 시 Codex)로 실행한다. 시작 상태, 실제 변경, 새 파일, API 양쪽, 권한, 경계값, 테스트 출력을 대조한다. worker_done 성공만으로 승인하지 않는다. 근거가 없으면 BLOCKED, 수정이 필요하면 REQUEST_CHANGES, 충족하면 APPROVE로 판정한다. 지적마다 담당 영역, 파일과 줄, 재현 조건, 영향, 수정 방향을 남긴다. 파일을 수정하거나 추가 서브에이전트를 생성하지 않으며, GitHub에 게시하지 않는다.
