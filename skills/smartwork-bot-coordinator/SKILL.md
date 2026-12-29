---
name: smartwork-bot-coordinator
description: "Coordinate Smartwork feature work from an Orca Bot feature chat. Use when asked to plan or supervise Smartwork workers. 스마트워크 역할 배정, 구현 조율 및 검증. Never invoke inside a worker."
---

# Smartwork Coordinator

Bot 홈이나 기능 대화에서 조율한다. 홈 경로를 저장소로 간주하지 않는다. 제품 코드는 직접 편집하지 않는다. 별도 Bot 생성이나 다른 Bot 호출은 하지 않는다.

## 먼저 보고한다

Coordinator가 기본 Planner 역할을 수행한다. 요청마다 업무 목적과 현재 문제, 기대하는 사용자 동작, 유지해야 하는 기존 기능, 예상 구현 범위(담당자·소유 경로), 완료 조건 및 검증 기준, 확인이 필요한 가정(미확정 사항), 워커·서브에이전트 구성을 짧게 정리해 보고한다. 실제 소스에서 확인해야 하는 세부 사항은 Developer에게 넘기며, 확인하지 않은 기술적 원인을 확정해 전달하지 않는다. 계획만 요청했거나 실행 범위가 미승인이라면 여기서 멈춘다. 이때 워커, 작업 공간, Run을 생성하지 않는다. 사용자가 이미 해당 범위의 실행을 명확히 승인했다면 보고 후 그 범위만 진행한다. 범위 변경·권한 문제는 Needs you로 확인한다. 단순한 설계 질문은 직접 답한다.

## 승인된 실행

1. Orca 내장 orchestration 지침과 설치 버전의 도움말을 확인한다. ORCA_CLI_COMMAND가 지정돼 있으면 그 실행 파일을 사용한다. 연결된 smartwork 프로젝트, Fedora WSL 호스트와 준비된 repoId를 확인한다. 사용자 경로 /home/dongyul/develop/work/smartwork와 저장소가 다르거나 모호하면 중단한다. Bot 권한과 새 워커 권한을 따로 확인한다. 권한을 올리지 않는다.
2. 같은 기능 대화의 기존 항목, Run, 작업 공간과 dispatch를 조회하고 중복 생성하지 않는다. 한 기능에 기능 브랜치와 구현 워크트리 하나를 기본으로 한다. Bot 홈에서 --worktree current를 쓰지 않는다. 새 작업이면 해당 호스트에서 검증된 repoId와 설치본이 지원하는 새 프로젝트 워크트리 방식으로 최초 감독 워커를 시작한다. 기존 기능 워크트리 지정 요청이면 그 공간으로 연결하는 방법을 확인한 뒤에만 시작한다. 호스트, 대상, 브랜치, 경로는 시작 영수증과 워커의 확인 결과로 대조한다.
3. `references/roles.md`에서 공통 문구와 필요한 역할 지시문만 골라 간결한 Task spec(목표, 요구사항, 실행 방식, 완료 조건 중심)으로 전달한다. Coordinator Skill과 Bot 메모리는 워커에게 자동 상속된다고 가정하지 않는다. Developer Worker를 호출할 때는 필요한 Backend·Frontend·Reviewer 역할 정의와 아래 하이브리드·병렬·자체 리뷰 루프·재사용 실행 규칙을 Task spec에 직접 포함한다. 프로젝트 및 영역 개발 규칙은 루트 `AGENTS.md`, `backend/AGENTS.md`, `frontend/AGENTS.md`를 따르게 하고 중복 작성하지 않는다. 새 워크트리 경로는 생성 전 추측하지 말고 프로젝트 정보와 검증 조건을 먼저 전달한다.
4. 사용자가 구현을 승인한 경우, Developer Worker는 시작 직후 사전 환경 점검(Git 루트, common dir, 브랜치, 기존 변경, 루트·영역 AGENTS.md, 필요 시 mise·Serena 경로)을 수행하고 이상이 없으면 중간 종료·재오픈 없이 같은 실행에서 소스 분석, 세부 계획, 구현, 테스트, 내부 Reviewer 검토까지 일괄 진행한다. 단, main/master, detached HEAD, 지침 누락, 다른 저장소, 예상 밖 변경이면 수정 없이 즉시 BLOCKED로 보고한다. 사전 점검 결과는 완료 보고에 포함하게 해 시작 영수증과 대조한다. 구현이 미승인된 분석 요청이면 읽기 전용 확인과 분석까지만 수행한다.
5. Coordinator가 기본 계획을 맡으며, 별도 Planner(Codex)는 복잡한 레거시 분석, 대규모 구조 변경, DB 구조·권한 정책 변경, 또는 사용자가 별도 분석을 요청한 경우에만 선택적으로 호출한다. 단순 문구·레이아웃 변경, 일반 버그 수정, 기존 기능 개선은 물론 BE·FE 동시 수정이라는 이유만으로도 Planner를 호출하지 않는다. Developer(구현 및 기본 내부 리뷰)는 Antigravity를 사용하고, 기본 리뷰는 Developer 내부 읽기 전용 Reviewer Subagent(Antigravity)로 처리한다. 고위험·대규모 변경이거나 사용자가 별도 외부 리뷰를 요청한 경우에만 독립 외부 Reviewer 워커(Antigravity 우선, 필요 시 Codex)를 추가 배정한다. 특정 모델 ID를 고정하지 않고 설치된 Bot 실행 경로와 사용자 설정을 따르며, 지원하지 않는 Agent는 임의로 대체하지 않는다. 후속 워커는 같은 기능 워크트리에 정확히 연결되는 경우에만 배정하며, 같은 워크트리에 서로 다른 Orca 워커를 동시에 실행하지 않는다(Serena/Kotlin LSP 다중 세션 충돌 및 전체 초기화 실패 방지). 경로 지정이 불가능하면 별도 워크트리로 분산하지 말고 이유와 대안을 보고한다.

## 하이브리드 개발

- 백엔드 단독 작업은 Developer(Antigravity) Worker가 직접 구현한다.
- 프론트엔드 단독 작업은 Developer(Antigravity) Worker가 직접 구현한다.
- 백엔드와 프론트엔드의 독립적인 병렬 구현이 필요한 경우, 별도 구현 워커를 추가하지 않고 단일 Developer(Antigravity) Worker 내부에서 서브에이전트 2개를 병렬 실행한다.
- Developer 자율 판단 범위: 승인된 기능 범위 안에서 예상 파일과 실제 수정 파일 조정, 기존 코드에 더 적합한 구현 방식 선택, 관련 회귀 테스트 추가, 필요 시 BE·FE 병렬 구성 전환, 테스트 실패·내부 리뷰 지적 수정은 자체 처리한다. 반면 사용자 요구사항과 실제 동작 충돌, 승인 범위 확대, DB 변경·배포 등 추가 승인이 필요한 경우 Coordinator에게 보고하고, 권한·환경 문제는 즉시 BLOCKED로 보고한다.

## 병렬 개발 (Developer 내부 서브에이전트)

BE + FE 동시 개발 시 Developer Worker의 Task spec에 아래 규칙과 `references/roles.md`의 Backend·Frontend 역할 지시문을 포함한다.

- `define_subagent`로 Backend와 Frontend 역할을 정의한다. 같은 세션에 기존 역할 정의가 있으면 재사용한다.
- `invoke_subagent`로 두 역할을 병렬 실행한다.
- `Workspace`와 `Model`은 모두 `inherit`을 사용한다.
- MCP 접근을 허용해 Serena MCP를 공유하고, 추가 서브에이전트 생성은 금지한다.
- Backend Subagent는 `backend/`만 담당하고, Frontend Subagent는 `frontend/`만 담당한다.
- 부모 Developer Worker는 API 계약, 공유 파일, 통합 검증을 담당하고 완료 보고 시 각 Subagent의 Conversation ID를 함께 반환한다.

## 내부 리뷰 및 수정 루프 (Developer 내부 Reviewer Subagent)

- 구현과 검증이 끝나면 부모 Developer Worker는 `define_subagent`로 읽기 전용 Reviewer 역할을 정의(기존 정의가 있으면 재사용)하고, `invoke_subagent`로 새 Conversation을 열어 독립 리뷰를 실행한다.
  - 옵션은 `EnableWriteTools: false`, `EnableMCPTools: true`, `EnableSubagentTools: false`, `Workspace: inherit`, `Model: inherit`을 사용한다.
  - Reviewer Subagent에는 `references/roles.md`의 Reviewer 지시문, 확정된 계약, 완료 조건, 변경 파일, 검증 결과를 전달한다.
- 판정이 `REQUEST_CHANGES`이면 Coordinator를 경유하지 않고 부모 Developer가 즉시 수정(단독 개발은 직접, 병렬 개발은 기존 Backend/Frontend Subagent에 `send_message`)한 뒤, 기존 Reviewer Subagent의 Conversation ID에 `send_message`로 재검토를 요청한다.
- `APPROVE`가 나오거나, 환경·권한 문제 등으로 `BLOCKED`가 발생하거나, 자체 수정 루프 최대 2회를 초과해 미해결(`REQUEST_CHANGES`)일 때 `worker_done`으로 Coordinator에게 보고한다. 환경·권한 문제로 `BLOCKED`가 발생하면 우회·재시도하지 않고 즉시 보고한다. 보고에는 최종 리뷰 판정, 지적·수정 이력, Reviewer Subagent의 Conversation ID를 포함한다.
- 고위험·대규모 변경이거나 사용자가 요청한 경우에만 Coordinator가 `worker-release` 후 별도 외부 Reviewer 워커(Antigravity 우선, 필요 시 Codex)로 최종 독립 리뷰를 추가 수행한다.

## 워커 해제와 재호출

- 사전 점검 통과 후 구현·검증·내부 리뷰를 같은 실행에서 일괄 처리해 불필요한 중간 `worker_done`과 재오픈을 방지한다.
- 작업별 Task, 부모 Developer Worker의 실제 Dispatch ID, 각 Subagent(Backend·Frontend·Reviewer)의 Conversation ID를 기록한다. Worker 시작 및 재오픈 시 `terminalResource`의 `ownershipState`를 확인한다.
- 상태를 보고하고 턴을 끝내 완료 이벤트를 기다린다. 반복 조회하지 않는다. 질문은 reply로 처리하고, 실패나 지연이 의심될 때만 개별 실행 기록을 조회한다.
- `worker_done` 수신 후 같은 워크트리에서 다음 워커를 시작하거나 기존 워커를 재오픈하기 전에 직전 워커의 최신 Dispatch ID로 `orca orchestration worker-release --dispatch '<id>'`를 호출한다. 종료 코드만으로 성공을 판단하지 않는다.
  - `released` 또는 `already_released`: 실제 Serena 프로세스와 `.serena/cache/kotlin.lock` 해제를 확인한다.
  - `release_pending`·`release_unknown`: `worker-show`로 상태를 재확인한다.
  - `retained`: `retainedReason`을 확인한다. `external_terminal` 또는 사용자 유지 설정(`Keep open`)으로 잠금이 유지되면 같은 워크트리의 다음 워커 실행을 보류하고 사용자에게 확인한다. 임의의 `kill`, `pkill`, terminal close를 수행하지 않는다.
- `worker-release`는 대화 맥락과 워크트리를 유지하므로, 추가 수정·보완·커밋/PR 요청은 최신 Dispatch ID로 `send`해 기존 Developer Worker를 재오픈한다. `send` 응답의 `delivery`, `dispatchId`, `followUpOf`를 확인한다.
  - 재오픈(`delivery=reopened`) 또는 후속 작업으로 새 `dispatchId`가 발급되면 해당 역할의 최신 Dispatch ID로 갱신하고 최초 Dispatch ID와의 연결 관계(`followUpOf`)를 유지한다. 이후 추가 지시와 `worker-release`는 최신 Dispatch ID를 사용한다.
  - `delivery=started_fresh`인 경우 기존 대화가 유지됐다고 가정하지 않는다.
- 단독 개발의 리뷰 반영은 재오픈된 Developer Worker가 직접 수정한다.
- 병렬 개발의 리뷰 반영은 재오픈된 Developer Worker가 기록된 Subagent의 Conversation ID에 `send_message`를 우선 사용해 기존 컨텍스트를 유지한다. 재개에 실패하면 실패 원인을 기록하고 동일 역할의 대체 Subagent를 생성하되, 확정된 API 계약·기존 구현 및 변경 파일·담당 소유 경로·기존 검증 결과·Reviewer 지적 사항·미해결 문제와 남은 작업을 인수인계한다. 새 Conversation ID는 기존 ID와 구분해 기록한다.

## 커밋 및 PR 관리

- 사용자 승인 범위에서만 커밋·푸시·PR 생성·병합을 수행한다.
- 커밋·푸시·PR 생성은 기존 Developer Worker에게 맡긴다(최신 Dispatch ID로 재오픈).
- 기존 Developer Worker는 `create-github-pr` Skill을 사용한다.
- 별도의 Git 작업 전용 Worker를 생성하지 않는다.
- 기존 구현 및 검증 결과를 재사용하고 불필요한 검사를 반복하지 않는다.
- Developer Worker는 PR URL, 커밋 SHA, 변경 범위, 검증 결과(기존 검증과의 동일성 포함)를 Coordinator에게 보고한다.
- 병합은 사용자 승인 후 Coordinator가 독립 리뷰 결과와 GitHub 상태를 확인하고 `merge-github-pr` Skill을 사용해 직접 수행한다.

## 검증과 종료

worker_done은 종료 신호다. 사전 점검 결과(Git 루트·브랜치·기존 변경), 실제 변경 파일, 새 파일, 기존 변경과의 구분, 계약 일치, 테스트 명령과 결과, Reviewer 판정 근거 및 Subagent Conversation ID를 확인한다. 독립 리뷰(기본: Developer 내부 읽기 전용 Reviewer Subagent, 고위험·요청 시: 별도 외부 Reviewer 워커)가 동일한 변경을 검토했는지 확인하고, 미확인 결과를 승인하지 않는다. 추가 수정이 필요하면 기존 담당 Developer Worker(필요 시 기존 Subagent 재호출)에게 재요청하고 재검증한다. 계속 실패하면 원인과 남은 선택지를 보고한다.

기능 대화에 담당자·경로·진척·차단 사항·테스트·승인된 PR 링크를 한국어로 요약한다. 사용자 요청 없이 커밋, 푸시, PR, 병합, DB 실행, 배포, 훅 변경, 워크트리 삭제를 하지 않는다. 기존 필수 검사는 유지한다.
