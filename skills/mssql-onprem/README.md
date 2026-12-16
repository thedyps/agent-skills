# mssql-onprem 설치와 첫 연결

Node.js로 프로필을 관리하고 Microsoft **ODBC sqlcmd**로 SQL을 실행합니다. WSL에서는 Windows 로그인 계정으로 프로필을 암호화합니다. Windows, macOS, 일반 Linux에서는 [@napi-rs/keyring](https://github.com/Brooooooklyn/keyring-node)으로 OS 키링에 보관합니다. Python과 GPG는 필요 없습니다.

## 1. 스킬 설치

에이전트를 실행할 환경에 [Node.js](https://nodejs.org/en/download) 22.20.0 이상과 npm, Git을 준비하세요. 스킬을 이미 설치했다면 다음 단계로 넘어가세요. DB 스킬만 설치하려면 대상 프로젝트 루트에서 실행하세요.

```sh
npx skills add thedyps/agent-skills --skill mssql-onprem mssql-procedure-inspect
```

여러 프로젝트에서 사용하려면 설치 명령에 `-g`를 추가하세요. 아래 명령은 **프로젝트 루트**에서 실행합니다. 전역으로 설치했다면 첫 줄을 `cd ~/.agents/skills/mssql-onprem`으로, 스킬 저장소를 직접 사용한다면 `cd skills/mssql-onprem`으로 바꾸세요. PowerShell에서 스크립트 실행이 차단되면 `npx.cmd`, `npm.cmd`를 사용하세요.

```sh
cd .agents/skills/mssql-onprem
npm run setup
```

- **WSL**에서는 `setup`이 임시 값으로 Windows DPAPI 암호화, 파일 저장, 복호화를 검사합니다. `READY wsl-dpapi`를 확인하세요. 별도 키링 모듈을 설치하지 않습니다. 오류가 나면 [WSL 문제 해결](references/troubleshooting.md#wsl의-windows-dpapi)을 확인하세요.
- **다른 OS**에서는 잠금 파일에 고정된 네이티브 모듈을 사용자별 `~/.config/ai-skills/mssql-onprem/node-*`에 설치합니다. 같은 환경의 여러 프로젝트에서 공유합니다. OS, CPU 아키텍처 또는 의존성 잠금 파일이 바뀌면 다시 실행하세요.

## 2. 운영체제별 준비

[Microsoft sqlcmd 설치 안내](https://learn.microsoft.com/en-us/sql/tools/sqlcmd/sqlcmd-download-install?view=sql-server-ver17#download-and-install-sqlcmd-odbc)의 ODBC 버전을 사용하세요. Go 버전은 일부 옵션과 인증서 처리 방식이 다릅니다. 에이전트가 사용할 터미널에서 `sqlcmd '-?'`로 확인하세요.

### Windows

1. [Microsoft ODBC Driver 18](https://learn.microsoft.com/en-us/sql/connect/odbc/download-odbc-driver-for-sql-server)과 [Microsoft Command Line Utilities](https://learn.microsoft.com/en-us/sql/tools/sqlcmd/sqlcmd-download-install?view=sql-server-ver17#download-and-install-sqlcmd-odbc)를 설치하세요.
2. PowerShell을 다시 열고 다음 두 명령을 실행하세요. 여러 실행 파일이 나오면 ODBC 버전의 디렉터리를 PATH에서 우선하세요.
3. Windows 자격 증명 관리자에 현재 사용자 계정으로 저장합니다. Windows에서 바로 사용할 수 있습니다.

```powershell
where.exe sqlcmd
sqlcmd '-?'
```

### macOS

[Homebrew](https://brew.sh/ko/)를 준비하고 [Microsoft 설치 안내](https://learn.microsoft.com/en-us/sql/connect/odbc/linux-mac/install-microsoft-odbc-driver-sql-server-macos)에 따라 라이선스 조건을 확인하세요. Apple Silicon에서는 기본 ARM64 터미널을 사용하세요.

```sh
brew install unixodbc
brew tap microsoft/mssql-release https://github.com/Microsoft/homebrew-mssql-release
brew update
brew install msodbcsql18 mssql-tools18
odbcinst -q -d
sqlcmd '-?'
```

필요하면 `export PATH="$(brew --prefix mssql-tools18)/bin:$PATH"`로 ODBC 버전을 우선하세요. 등록 시 로그인 키체인의 접근 요청이 표시될 수 있습니다.

### WSL과 Linux

WSL에서는 Linux용 Node.js, npm, sqlcmd와 에이전트를 같은 배포판의 같은 사용자로 실행하세요. `command -v node npm sqlcmd`로 경로를 확인하세요. Windows에서 직접 실행하는 스킬과 WSL 스킬은 프로필을 따로 관리합니다.

**WSL 기본 설정**은 [Windows 프로그램 실행 기능](https://learn.microsoft.com/en-us/windows/wsl/filesystems#run-windows-tools-from-linux)과 `/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe`를 사용합니다. WSL을 재시작해도 같은 PC와 Windows 계정에서 별도 키링 암호 입력 없이 프로필을 읽을 수 있습니다. GNOME Keyring이나 D-Bus를 준비할 필요가 없습니다.

#### Ubuntu 24.04

```sh
sudo apt-get update
sudo apt-get install curl ca-certificates unixodbc odbcinst
curl -fsSLO https://packages.microsoft.com/config/ubuntu/24.04/packages-microsoft-prod.deb
sudo dpkg -i packages-microsoft-prod.deb
sudo apt-get update
sudo apt-get install msodbcsql18 mssql-tools18
```

#### Fedora 44

`rpm -q msodbcsql18 mssql-tools18`로 먼저 확인하세요. Fedora는 Microsoft의 [지원 배포판 목록](https://learn.microsoft.com/en-us/sql/connect/odbc/linux-mac/installing-the-microsoft-odbc-driver-for-sql-server)에 없습니다. 아래는 외부 저장소 사용이 허용된 환경에서 RHEL 9 패키지를 쓰는 호환 설치 예시입니다.

```sh
sudo dnf install curl unixODBC
curl -fsSL https://packages.microsoft.com/config/rhel/9/prod.repo -o mssql-release.repo
sudo install -m 644 mssql-release.repo /etc/yum.repos.d/mssql-release.repo
sudo dnf install msodbcsql18 mssql-tools18
```

#### PATH와 저장소 선택

도구 설치 중 라이선스를 확인하고 첫 줄을 현재 셸과 사용하는 `~/.bashrc` 또는 `~/.zshrc`에 적용하세요.

```sh
export PATH="/opt/mssql-tools18/bin:$PATH"
odbcinst -q -d
sqlcmd '-?'
```

- **WSL**에서 새로 등록할 때는 `Store: wsl-dpapi`가 표시됩니다. Windows 호출이 차단되면 DB 정보를 묻기 전에 중단합니다. 기존 `secret-service`, `keyutils` 별칭은 기존 저장소를 계속 사용합니다. [기존 별칭 전환 방법](references/troubleshooting.md#wsl의-windows-dpapi)을 참고하세요.
- **일반 Linux**는 사용자 D-Bus의 [Secret Service](references/troubleshooting.md#linux의-secret-service)를 사용합니다. GNOME Keyring, KWallet 등 이미 사용 중인 구현을 이용하세요.
- **임시 저장**은 Linux 커널 키링을 지원하는 환경에서 `node scripts/mssql.mjs init dev --session`으로 선택합니다. WSL에서 이 옵션이나 기존 Linux 저장소를 사용할 때만 `npm run setup -- --keyring`으로 모듈을 설치하세요. 임시 항목은 로그아웃이나 재시작으로 사라질 수 있습니다.

## 3. 프로필 등록과 확인

`dev`는 예시입니다. 본인 터미널에서 스킬 폴더로 이동해 프로필별로 한 번 등록하세요. **기존 GPG 사용자도 다시 등록합니다.** 새 버전은 `~/.config/ai-skills/mssql-onprem/`을 사용하고, 이전 `~/.config/ai-skills/mssql/`의 파일은 읽거나 변경하지 않습니다. 같은 별칭을 다시 사용해도 됩니다.

```sh
node scripts/mssql.mjs init dev
node scripts/mssql.mjs status dev
node scripts/mssql.mjs test dev
node scripts/mssql.mjs query dev "SELECT DB_NAME() AS database_name"
```

1. 호스트 이름 또는 IPv4, 포트(기본 1433), 기본 DB, SQL 사용자 이름을 입력합니다.
2. TLS 인증서 검증 생략 질문에는 기본값 `N`을 권장합니다. 해당 서버의 자체 서명 인증서를 명시적으로 신뢰한 경우에만 `y`를 선택하면 그 프로필에 한해 `-C`를 사용합니다.
3. `SQL password`에 입력한 비밀번호는 표시되지 않습니다. 프로필 저장이 끝나면 `SAVED`가 표시됩니다. 등록 중에는 DB에 연결하지 않습니다.
4. `READY`는 프로필을 읽을 수 있다는 뜻입니다. 실제 접속은 `test`에서 `SELECT 1`로 확인합니다.

## 4. 관리 명령

| 명령 (`node scripts/mssql.mjs` 뒤에 추가) | 동작 |
|---|---|
| `list` / `status` | 등록된 별칭만 확인합니다. `status`는 모듈과 sqlcmd도 확인합니다. |
| `add demo` | 별도 프로필을 등록합니다. |
| `edit dev` | 기존 접속 정보를 확인하고 TLS 설정과 비밀번호를 다시 입력합니다. |
| `unlock dev` | 프로필을 읽을 수 있는지 재확인합니다. WSL DPAPI는 별도 잠금 해제가 필요 없습니다. |
| `remove dev` | 별칭을 다시 입력해 확인한 뒤 해당 암호화 파일 또는 키링 항목과 표시 파일을 삭제합니다. |
| `query dev -d SampleApp -i ./report.sql` | 같은 서버의 지정한 DB에서 UTF-8 SQL 파일을 실행합니다. |

등록·수정·삭제·잠금 해제는 본인 터미널에서 진행합니다. `~/.config/ai-skills/mssql-onprem/keyring/profile-<별칭>.store`에는 저장소 종류를 기록합니다. WSL DPAPI는 이 파일에 [현재 Windows 사용자 범위](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.dataprotectionscope)로 암호화한 프로필도 저장합니다. 파일에 접근할 수 있고 같은 Windows 계정으로 실행되는 프로세스도 복호화할 수 있습니다. 필요한 DB 권한만 부여하세요.

DPAPI와 데이터를 주고받을 때는 표준 입출력 파이프를 사용합니다. 비밀번호는 명령행에 넣지 않고 해당 sqlcmd 자식 프로세스에만 [SQLCMDPASSWORD](https://learn.microsoft.com/en-us/sql/tools/sqlcmd/sqlcmd-utility?view=sql-server-ver17)로 전달합니다.

[쿼리 예시](references/sqlcmd.md) · [문제 해결](references/troubleshooting.md) · [프로젝트 문서 양식](templates/MSSQL.md) · [프로필 구조 예시](templates/connections.example.json)

프로필 구조 예시는 설명용입니다. 이 파일에 실제 계정이나 비밀번호를 입력하지 마세요.
