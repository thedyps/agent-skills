# mssql-procedure-inspect

SQL Server에 등록된 저장 프로시저를 이름 또는 본문으로 검색하고, 실행 없이 매개변수·정의·첫 결과셋을 확인한다. [mssql-onprem 설치 및 프로필 등록](../mssql-onprem/README.md)을 먼저 완료한다. 별도 인증 설정은 없다.

저장소 루트에서 아래 예시의 `dev`, `SampleApp`, `sales`, `GetOrder`를 자신의 대상에 맞게 바꿔 실행한다.

```bash
client=skills/mssql-onprem/scripts/mssql.py
queries=skills/mssql-procedure-inspect/queries
python3 "$client" status dev
python3 "$client" query dev -d SampleApp -i "$queries/find.sql" --param term=Order
python3 "$client" query dev -d SampleApp -i "$queries/inspect.sql" --param schema=sales --param name=GetOrder
```

정의가 보이는 범위는 계정의 메타데이터 조회 권한에 따라 달라진다. [sys.parameters](https://learn.microsoft.com/en-us/sql/relational-databases/system-catalog-views/sys-parameters-transact-sql?view=sql-server-ver17)에서 확인되지 않는 T-SQL 기본값은 본문에서 확인한다. [첫 결과셋 메타데이터 함수](https://learn.microsoft.com/en-us/sql/relational-databases/system-dynamic-management-objects/sys-dm-exec-describe-first-result-set-for-object-transact-sql?view=sql-server-ver17)는 동적 SQL과 임시 테이블 등으로 결과를 판단할 수 없는 경우가 있다. 추가 검색과 정의 조회 방법은 [SKILL.md](SKILL.md)에 있다.
