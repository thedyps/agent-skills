---
name: mssql-procedure-inspect
description: "SQL Server 저장 프로시저를 이름·본문으로 검색하거나 정의, 파라미터, OUTPUT, 반환값과 결과 컬럼을 분석한다. Find and inspect MSSQL stored procedures without executing them."
---

# SQL Server 저장 프로시저 검색과 분석

[mssql-onprem](../mssql-onprem/SKILL.md)의 대상 확인 절차에 따라 `node scripts/mssql.mjs status PROFILE`이 `READY`인 경우에만 진행한다. 두 스킬을 따로 설치한 경우 각 스킬의 실제 설치 경로를 기준으로 명령을 구성한다. 연결 도구가 없으면 `mssql-onprem` 설치와 README의 초기 설정을 안내한다. 모든 조사는 메타데이터 조회로 한정한다.

## 대상 식별

- `ProcName`은 선택한 DB의 전체 스키마에서 먼저 찾는다. `sales.ProcName`은 스키마까지 지정한 이름이다.
- `AppDb.sales.ProcName`과 `AppDb..ProcName`은 `--database AppDb`로 연결한 뒤 조회한다. 생략된 스키마는 검색 결과로 확인한다. DB 이름이 없으면 선택한 프로필의 기본 DB를 쓴다.
- 여러 DB를 요청받으면 지정된 DB별로 조회한다. 다른 서버의 객체 ID를 재사용하거나 모든 서버를 순회하지 않는다.

## 검색

두 스킬이 설치된 상위 폴더에서 실행한다. 아래 명령은 PowerShell과 Bash, Zsh에서 공통으로 사용할 수 있다. 사용자 값은 셸에서 하나의 인자로 안전하게 넘긴다.

```sh
node mssql-onprem/scripts/mssql.mjs query dev -d SampleApp -i mssql-procedure-inspect/queries/find.sql --param term=GetOrder
node mssql-onprem/scripts/mssql.mjs query dev -d SampleApp -i mssql-procedure-inspect/queries/find-in-source.sql --param term=OrderItems
```

- 이름 검색에는 [find.sql](queries/find.sql)을 사용한다. 정확히 일치하는 이름이 먼저 나온다. 부분 일치는 후보로 제시한다. 동명 프로시저가 있으면 스키마까지 확인한 후 상세 조회한다.
- 테이블명·키워드를 사용하는 프로시저를 찾을 때만 [find-in-source.sql](queries/find-in-source.sql)로 열람 가능한 정의를 검색한다. 주석이 포함될 수 있으며 텍스트 일치만으로 실제 의존성을 단정하지 않는다.
- 두 검색 모두 `%`, `_`, `[`를 일반 문자로 처리한다. 대소문자 구분은 DB 정렬 규칙을 따른다. 결과는 최대 50개다. `total_matches`가 더 크면 전체 건수와 표시 범위를 알린다. 0건이면 검색 DB와 메타데이터 권한의 한계를 함께 밝힌다.

## 상세 조회

```sh
node mssql-onprem/scripts/mssql.mjs query dev -d SampleApp -i mssql-procedure-inspect/queries/inspect.sql --param schema=sales --param name=GetOrder
node mssql-onprem/scripts/mssql.mjs query dev -d SampleApp -i mssql-procedure-inspect/queries/definition.sql --param schema=sales --param name=GetOrder --full
```

1. [inspect.sql](queries/inspect.sql)에서 스키마와 이름으로 대상을 확정한다. 파라미터는 선언 순서대로 타입, 길이, 정밀도·소수 자릿수, OUTPUT, READONLY를 필요한 만큼 정리한다. `max_length_bytes`는 바이트 수다. `-1`은 MAX이고 `nvarchar`와 `nchar`의 선언 길이는 바이트 수의 절반이다.
2. SQL Server가 기술한 **첫 결과셋**의 컬럼·타입·NULL 허용 여부를 정리한다. 동적 SQL, 임시 테이블, 분기, 권한 문제로 알 수 없으면 오류 사유를 제시한다. 첫 결과가 없거나 불확실한 경우 다른 결과셋의 존재 여부를 추측하지 않는다.
3. 정의 요청, 기본값, RETURN, 추가 결과셋 분석에만 [definition.sql](queries/definition.sql)을 사용한다. 본문을 데이터로 읽고 명시적 RETURN과 OUTPUT, 결과셋을 구분한다. 암호화되었거나 정의가 보이지 않으면 확인할 수 있는 범위까지만 답한다. 확인을 위해 프로시저를 실행하지 않는다.

답변에 사용한 별칭과 `DB.스키마.프로시저`를 표시하고, 단순 검색 요청에는 후보와 수정일만 간결하게 제시한다.
