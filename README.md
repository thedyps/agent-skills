# 에이전트 스킬 모음

코딩 에이전트와 함께 GitHub 풀 리퀘스트(PR)를 만들고 검토하거나, SQL Server의 테이블과 저장 프로시저를 조사할 때 쓰는 스킬 모음입니다.

## 설치

Node.js와 `npx`가 있는 터미널에서 [Skills CLI](https://github.com/vercel-labs/skills/blob/main/docs/commands.md)로 필요한 스킬을 설치하세요. `-g`를 붙이면 여러 프로젝트에서 공통으로 사용할 수 있습니다. 현재 프로젝트에서만 사용하려면 프로젝트 루트에서 `-g`를 빼고 실행하세요.

**GitHub PR 스킬 3개**

```bash
npx skills add thedyps/agent-skills -g --skill create-github-pr review-github-pr merge-github-pr
```

**SQL Server 스킬 2개**

```bash
npx skills add thedyps/agent-skills -g --skill mssql-onprem mssql-procedure-inspect
```

모든 스킬을 한 번에 설치하려면 `npx skills add thedyps/agent-skills -g --skill '*'`를 실행하세요. 글로벌 설치 목록은 `npx skills list -g`로 확인할 수 있습니다.

## GitHub PR

Git과 [GitHub CLI](https://cli.github.com/)가 필요합니다. `gh auth status`로 현재 계정을 확인하고, 로그인이 필요하면 `gh auth login`을 실행하세요.

| 스킬 | 주요 기능 | 요청 예시 |
|---|---|---|
| [`create-github-pr`](skills/create-github-pr/SKILL.md) | 변경 범위와 검증 결과를 확인하고 PR을 생성하거나 갱신합니다. | 현재 브랜치의 변경 사항을 검증하고 `main`으로 PR을 만들어 줘. |
| [`review-github-pr`](skills/review-github-pr/SKILL.md) | PR이나 로컬 변경 사항을 읽기 전용으로 검토하고 결과를 대화에서 전달합니다. | PR #42에서 기존 동작이 달라질 수 있는 부분을 찾아 줘. |
| [`merge-github-pr`](skills/merge-github-pr/SKILL.md) | 독립 리뷰와 필수 검사를 확인하고, 명시적으로 요청받으면 `main`에 스쿼시 병합합니다. | PR #42를 병합할 수 있는지 확인하고 남은 조건만 알려 줘. |

병합 가능 여부만 물으면 실제 병합은 진행하지 않습니다. 병합까지 원할 때는 대상 PR과 함께 “PR #42의 조건이 충족되면 스쿼시 병합해 줘”처럼 요청하세요.

## SQL Server

| 스킬 | 주요 기능 | 요청 예시 |
|---|---|---|
| [`mssql-onprem`](skills/mssql-onprem/README.md) | 암호화한 접속 프로필과 `sqlcmd`로 테이블 구조를 조회하거나 SQL 파일을 실행합니다. | dev와 demo의 `dbo.Orders` 테이블에서 컬럼 타입이 다른 부분을 찾아 줘. |
| [`mssql-procedure-inspect`](skills/mssql-procedure-inspect/README.md) | 프로시저를 이름이나 본문으로 찾고, 실행 없이 정의와 매개변수, 첫 결과셋을 확인합니다. | dev에서 `OrderItems`를 참조하는 프로시저를 찾고 입력값을 정리해 줘. |

### 첫 연결

두 스킬은 `mssql-onprem`의 접속 프로필을 함께 사용합니다. 먼저 [Linux·WSL 설치 안내](skills/mssql-onprem/README.md)에 따라 Python, ODBC 드라이버, `sqlcmd`, GnuPG, `gpg-agent`, `pinentry`를 준비하세요.

본인 터미널에서 `dev` 프로필을 등록하세요. **`SQL password`에는 DB 비밀번호를, GPG 입력창에는 별도의 암호 문구를 입력하세요.** GPG 암호 문구는 저장한 접속 프로필의 잠금을 해제할 때 사용합니다.

아래는 글로벌 설치 경로가 `~/.agents/skills`인 경우의 예시입니다. 경로가 다르면 설치된 `mssql-onprem` 폴더로 이동하세요.

```bash
cd ~/.agents/skills/mssql-onprem
python3 scripts/mssql.py init dev
python3 scripts/mssql.py status dev
python3 scripts/mssql.py test dev
```

- `SAVED`가 나오면 프로필이 저장된 상태입니다.
- `READY`는 프로필을 복호화할 수 있다는 뜻입니다. `LOCKED`가 나오면 `python3 scripts/mssql.py unlock dev`를 실행하세요.
- `test dev`는 실제 서버에 접속해 `SELECT 1`을 실행합니다.

### 여러 환경 사용하기

`dev`와 `demo`처럼 서버나 계정이 다르면 프로필을 각각 등록하세요. 같은 폴더에서 다음 명령으로 `demo`를 추가할 수 있습니다.

```bash
python3 scripts/mssql.py add demo
python3 scripts/mssql.py test demo
python3 scripts/mssql.py list
```

프로필은 `~/.config/ai-skills/mssql/<별칭>.json.gpg`에 개별 저장됩니다. 잠금도 프로필별로 해제하므로 `demo`가 잠겨 있으면 `python3 scripts/mssql.py unlock demo`를 실행하세요.

프로젝트별로 DB 용도를 설명하려면 [환경·DB 목록 양식](skills/mssql-onprem/templates/MSSQL.md)을 비공개 프로젝트에 복사하고 `AGENTS.md`에서 연결하세요. 문서에는 프로필 별칭과 업무 용도를 적고, 계정과 비밀번호는 제외하세요.

연결에 문제가 있으면 [문제 해결 안내](skills/mssql-onprem/references/troubleshooting.md)를 참고하세요.
