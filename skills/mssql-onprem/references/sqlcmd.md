# sqlcmd로 쿼리 실행

`mssql-onprem` 설치 폴더에서 실행합니다. 별칭과 DB는 실제 요청에 맞추고 공백이 포함된 경로는 따옴표로 묶습니다. 아래 명령은 PowerShell, Bash, Zsh에서 공통으로 사용할 수 있습니다.

```sh
node scripts/mssql.mjs status dev
node scripts/mssql.mjs test dev
node scripts/mssql.mjs query dev "SELECT DB_NAME() AS database_name"
node scripts/mssql.mjs query dev -d SampleApp --file "./report.sql"
node scripts/mssql.mjs query dev -d SampleApp --param schema=dbo --param table=Orders "SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @schema AND TABLE_NAME = @table ORDER BY ORDINAL_POSITION"
```

여러 배치는 한 파일이나 표준 입력으로 한 번에 넘깁니다. 한글이 포함된 PowerShell 스크립트는 파이프의 인코딩 영향을 피하도록 UTF-8 파일과 `--file`을 사용하세요.

```sh
node scripts/mssql.mjs query dev -d SampleApp <<'SQL'
SET NOCOUNT ON;
SELECT TOP (100) TABLE_SCHEMA, TABLE_NAME
FROM INFORMATION_SCHEMA.TABLES
WHERE TABLE_TYPE = 'BASE TABLE'
ORDER BY TABLE_SCHEMA, TABLE_NAME;
GO
SELECT DB_NAME();
SQL
```

위 heredoc은 Bash와 Zsh 예시입니다. PowerShell에서는 다음처럼 사용할 수 있습니다.

```powershell
@'
SET NOCOUNT ON;
SELECT DB_NAME();
GO
SELECT @@VERSION;
'@ | node scripts/mssql.mjs query dev -d SampleApp
```

- `--param name=value`는 작은따옴표를 이스케이프해 첫 배치 앞에 `DECLARE @name nvarchar(max)`를 추가한다. 한 줄 문자열 값에 사용한다. 객체 식별자나 SQL 구문을 삽입하는 기능은 없다.
- SQL은 UTF-8 텍스트, 표준 입력, `-i/--file` 중 하나로 전달한다. `GO`는 별도 줄에 쓴다. `:r`, `:connect`, `!!` 같은 클라이언트 명령은 지원하지 않는다.
- 실행기는 [ODBC sqlcmd 옵션](https://learn.microsoft.com/en-us/sql/tools/sqlcmd/sqlcmd-utility?view=sql-server-ver17) 중 `-N`으로 암호화를 요청하고, `-b`로 SQL 오류를 종료 코드에 반영하며, `-x`로 변수 치환을 끈다. 긴 정의문은 `--full`로 조회한다. 이때 `-W` 대신 `-y 0`을 사용하므로 결과 범위를 좁힌다.
- `--database`는 연결 시의 DB를 정한다. 접근 가능한 DB와 변경 권한은 SQL Server 계정 권한으로 제한한다.
