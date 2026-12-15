# 쿼리 실행

아래는 스킬 디렉터리에서 실행하는 예시다. `dev`, `SampleApp`은 실제 요청의 프로필과 DB로 바꾼다. 다른 디렉터리에서 실행할 때는 스크립트 경로와 SQL 파일 경로를 각각 지정한다.

```bash
python3 scripts/mssql.py test dev
python3 scripts/mssql.py query dev "SELECT DB_NAME() AS database_name"
python3 scripts/mssql.py query dev -d SampleApp --file ./report.sql
```

테이블 목록은 표준 입력으로 조회할 수 있다. 인용된 heredoc은 셸의 변수 확장을 막는다.

```bash
python3 scripts/mssql.py query dev -d SampleApp <<'SQL'
SET NOCOUNT ON;
SELECT TOP (100) TABLE_SCHEMA, TABLE_NAME
FROM INFORMATION_SCHEMA.TABLES
WHERE TABLE_TYPE = 'BASE TABLE'
ORDER BY TABLE_SCHEMA, TABLE_NAME;
SQL
```

컬럼을 조회할 때는 스키마와 테이블을 함께 지정한다.

```bash
python3 scripts/mssql.py query dev -d SampleApp --param schema=dbo --param table=Orders <<'SQL'
SET NOCOUNT ON;
SELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, IS_NULLABLE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = @schema AND TABLE_NAME = @table
ORDER BY ORDINAL_POSITION;
SQL
```

- `--param name=value`는 작은따옴표를 이스케이프해 첫 배치 앞에 `DECLARE @name nvarchar(max)`를 추가한다. 한 줄 문자열 값에 사용한다. 객체 식별자나 SQL 구문을 삽입하는 기능은 없다.
- SQL은 UTF-8 텍스트, 표준 입력, `-i/--file` 중 하나로 전달한다. `GO`는 별도 줄에 쓴다. `:r`, `:connect`, `!!` 같은 클라이언트 명령은 지원하지 않는다.
- 실행기는 [ODBC sqlcmd 옵션](https://learn.microsoft.com/en-us/sql/tools/sqlcmd/sqlcmd-utility?view=sql-server-ver17) 중 `-N`으로 암호화를 요청하고, `-b`로 SQL 오류를 종료 코드에 반영하며, `-x`로 변수 치환을 끈다. 긴 정의문은 `--full`로 조회한다. 이때 `-W` 대신 `-y 0`을 사용하므로 결과 범위를 좁힌다.
- `--database`는 연결 시의 DB를 정한다. 접근 가능한 DB와 변경 권한은 SQL Server 계정 권한으로 제한한다.
