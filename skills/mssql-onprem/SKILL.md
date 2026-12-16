---
name: mssql-onprem
description: "SQL Server에 sqlcmd로 접속해 MSSQL 쿼리, 테이블·컬럼 조회, 스키마 확인, SQL 파일 실행을 수행한다. WSL DPAPI, OS 키링과 연결 오류를 진단한다."
---

# SQL Server 접속과 쿼리

## 대상 확인

1. 기본 문서 [MSSQL 환경·DB 목록 양식](templates/MSSQL.md)을 읽는다. 프로젝트 지침이 이 양식으로 작성한 실제 문서를 가리키면 그 문서에서 별칭과 DB 용도를 확인한다. 양식의 빈칸이나 예시를 접속 대상으로 사용하지 않는다.
2. 이 스킬의 설치 디렉터리를 기준으로 `node scripts/mssql.mjs status`를 실행한다. 등록된 별칭만 확인하며 DB에 접속하지 않는다. 문서가 없어도 대상이 명확하면 등록된 프로필을 사용할 수 있다. 환경이나 DB가 모호하면 필요한 항목만 확인한다. 운영 환경은 명시적으로 요청받았을 때만 선택한다.
3. 선택한 별칭으로 `node scripts/mssql.mjs status PROFILE`을 실행한다. `READY`면 같은 별칭으로 작업한다. DB를 지정하지 않으면 해당 프로필의 기본 DB가 사용된다. 지정한 DB가 있으면 `--database`로 넘긴다.

## 접속이 준비되지 않았을 때

- `MISSING_DEPENDENCY` 또는 `NOT_CONFIGURED`이면 [설치 및 최초 등록](README.md)을 안내한다. 사용자에게 실제 스킬 폴더 경로와 필요한 명령을 보여 준다. 모듈이 없으면 오류에 표시된 setup 명령을, 미등록이면 `node scripts/mssql.mjs init PROFILE`을 안내한다.
- WSL의 새 프로필은 Windows DPAPI가 기본이다. `DPAPI_UNAVAILABLE` 또는 `DPAPI_ERROR`이면 [WSL 문제 해결](references/troubleshooting.md#wsl의-windows-dpapi)을 안내한다. 기존 Linux 키링 별칭과 구분하고 같은 Windows 계정과 WSL 실행 환경을 확인한다.
- `LOCKED`이면 사용자가 OS 키링 잠금을 해제한 다음 터미널에서 `node scripts/mssql.mjs unlock PROFILE`을 실행하도록 안내한다. 다른 오류는 [문제 해결](references/troubleshooting.md)을 참고한다. 다른 서버나 계정으로 재시도하지 않는다.
- 에이전트는 `status`, `list`, `test`, `query`를 사용한다. 모듈 설치·등록·수정·삭제·잠금 해제는 사용자 터미널에서 한다. 채팅으로 인증 정보를 받거나 키링, DPAPI 파일, 이전 GPG 프로필에서 비밀 값을 직접 꺼내지 않는다. 저장소가 잠겼거나 사용 불가하면 사용자가 해결할 때까지 중단한다.

## 실행

- [sqlcmd 사용 예시](references/sqlcmd.md)에 따라 CLI로 실행한다. 사용자 입력값은 `--param`으로 넘긴다. 인증 인자나 셸 명령을 직접 조합하지 않는다.
- 기본은 범위를 제한한 조회다. 데이터·스키마 변경이나 부작용이 있는 프로시저 실행은 사용자가 해당 대상과 작업을 명시적으로 요청한 범위에서만 다룬다. 파일 입력은 실행 전에 내용을 확인한다.
- 프로시저 검색·정의·입출력 분석에는 설치된 `mssql-procedure-inspect`의 메타데이터 쿼리를 사용한다. 프로시저를 조사하려고 실행하지 않는다.
- 종료 코드와 SQL 오류를 확인한다. 응답에 사용한 별칭, DB와 확인한 사실을 요약한다. 불필요한 접속 정보와 민감한 결과는 노출하지 않는다.
