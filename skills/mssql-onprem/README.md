# mssql-onprem 설치와 첫 연결

SQL Server 로그인 하나를 프로필 하나로 등록한다. 스킬은 Python 표준 라이브러리와 ODBC 버전의 `sqlcmd`, GnuPG를 사용한다. Python 패키지는 따로 설치할 필요가 없다.

## 1. 필요한 도구 설치

Linux 또는 WSL의 **같은 사용자 환경**에 Python 3.10 이상, GnuPG 2.4 이상, `gpg-agent`, `pinentry`, unixODBC, Microsoft ODBC Driver 18, `mssql-tools18`을 준비한다. `cat /etc/os-release`로 배포판을 확인하고 해당 절차만 실행한다.

### Fedora 44 / WSL

```bash
sudo dnf install python3 gnupg2 gnupg2-gpg-agent pinentry curl unixODBC
rpm -q msodbcsql18 mssql-tools18
```

두 Microsoft 패키지가 이미 있으면 아래 단계는 건너뛴다. Fedora는 Microsoft의 [ODBC 지원 배포판 목록](https://learn.microsoft.com/en-us/sql/connect/odbc/linux-mac/installing-the-microsoft-odbc-driver-for-sql-server)에 없다. 아래는 Fedora 44에서 RHEL 9 패키지를 사용하는 호환 설치 예시다. 외부 저장소 사용이 허용된 환경에서만 적용한다.

```bash
curl -fsSL https://packages.microsoft.com/config/rhel/9/prod.repo -o mssql-release.repo
sudo install -m 644 mssql-release.repo /etc/yum.repos.d/mssql-release.repo
sudo dnf install msodbcsql18 mssql-tools18
```

### Ubuntu 24.04 / WSL

```bash
sudo apt-get update
sudo apt-get install python3 gnupg gpg-agent pinentry-curses curl ca-certificates unixodbc odbcinst
curl -fsSLO https://packages.microsoft.com/config/ubuntu/24.04/packages-microsoft-prod.deb
sudo dpkg -i packages-microsoft-prod.deb
sudo apt-get update
sudo apt-get install msodbcsql18 mssql-tools18
```

설치 중 라이선스 조건을 확인한다. 다른 버전에서는 [Microsoft의 sqlcmd 설치 안내](https://learn.microsoft.com/en-us/sql/linux/install-upgrade/setup-tools?view=sql-server-ver17)를 따른다.

### 셸과 GPG 확인

아래 두 줄을 사용하는 셸의 `~/.zshrc` 또는 `~/.bashrc`에 한 번만 추가하고 현재 터미널에서도 실행한다.

```bash
export PATH="/opt/mssql-tools18/bin:$PATH"
if [ -t 0 ]; then export GPG_TTY="$(tty)"; fi
```

GPG 홈은 사용자 본인 권한으로 만든다. `sudo` 없이 실행한다.

```bash
install -d -m 700 "${GNUPGHOME:-$HOME/.gnupg}"
gpgconf --launch gpg-agent
gpg-connect-agent 'GETINFO pid' /bye
python3 --version
gpg --version
gpg-agent --version
pinentry --version
odbcinst -q -d
sqlcmd '-?'
```

에이전트 PID와 `OK`, `ODBC Driver 18 for SQL Server`, `sqlcmd` 18 버전을 확인한다. Zsh에서는 `-?`를 따옴표로 감싼다.

## 2. 스킬 설치

이 저장소를 내려받은 뒤 루트에서 [Skills CLI](https://github.com/vercel-labs/skills)를 사용한다면 Node.js와 `npx`가 필요하다. 프로시저를 분석하려면 두 스킬을 함께 설치한다.

```bash
npx skills add . --skill mssql-onprem mssql-procedure-inspect
```

아래 명령은 설치된 `mssql-onprem` 폴더에서 실행한다. 이 저장소에서 직접 사용하려면 루트에서 `cd skills/mssql-onprem`으로 이동한다.

## 3. 사용자 터미널에서 최초 등록

```bash
python3 scripts/mssql.py status
python3 scripts/mssql.py init
```

첫 실행에서 `NOT_CONFIGURED`가 나오면 정상이다. `init`에서 `dev` 같은 프로필 별칭, 호스트 이름 또는 IPv4, 포트(기본 1433), 기본 DB, SQL 사용자 이름을 입력한다. 인증서 검증 생략은 기본값 `N`을 권장한다. 자체 서명 인증서를 신뢰하기로 한 서버에서만 `y`로 설정하면 그 프로필에만 `-C`가 적용된다.

1. `SQL password` 프롬프트에 DB 비밀번호를 입력한다. 화면에 표시되지 않는다.
2. GPG의 pinentry 창에서 **별도의 암호 문구**를 정하고 확인한다. 이 문구는 추후 잠금 해제에 필요하다.
3. `SAVED`가 나오면 아래 명령으로 캐시와 연결을 확인한다. 등록 단계에서 서버에 접속하지 않는다.

```bash
python3 scripts/mssql.py status dev
python3 scripts/mssql.py test dev
python3 scripts/mssql.py query dev "SELECT DB_NAME() AS database_name"
```

`READY`는 프로필을 복호화할 수 있다는 뜻이다. `test`는 실제로 접속해 `SELECT 1`을 실행한다. `LOCKED`일 때는 다음과 같이 사용자 터미널에서 잠금을 해제한 뒤 다시 시도한다.

```bash
python3 scripts/mssql.py unlock dev
python3 scripts/mssql.py status dev
```

## 4. 템플릿과 실제 설정

| 항목 | 용도 |
|---|---|
| [templates/MSSQL.md](templates/MSSQL.md) | 스킬이 기본으로 읽는 환경·호스트·DB 현황 양식. 실제 업무 정보는 필요한 경우 비공개 문서에 복사해 채우고 프로젝트 지침에서 연결한다. |
| [templates/connections.example.json](templates/connections.example.json) | 프로필 한 개의 암호화 전 구조를 보여 주는 예시. 편집하거나 비밀번호를 채워 저장할 필요가 없다. |
| `~/.config/ai-skills/mssql/<별칭>.json.gpg` | 사용자가 등록한 실제 접속 정보. 스킬을 업데이트해도 유지된다. |

`init`은 전체 프로필을 메모리에서 구성한 뒤 GPG 표준 입력으로 보내 [AES-256 대칭 암호화](https://www.gnupg.org/documentation/manuals/gnupg/Operational-GPG-Commands.html)한다. 디렉터리 권한은 700, 파일 권한은 600이다. 별도 개인키 파일은 필요 없다. 암호 문구를 잊으면 DB 접속 정보로 프로필을 다시 등록해야 한다.

[gpg-agent 캐시 설정](https://gnupg.org/documentation/manuals/gnupg/Agent-Options.html)은 변경하지 않는다. 캐시가 유효한 동안 같은 사용자 권한과 에이전트 소켓에 접근할 수 있는 다른 프로세스도 복호화할 수 있다. 조회용으로는 필요한 권한만 가진 DB 계정을 사용한다. 비밀번호는 실행 중인 `sqlcmd`에만 [SQLCMDPASSWORD](https://learn.microsoft.com/en-us/sql/tools/sqlcmd/sqlcmd-utility?view=sql-server-ver17)로 전달한다. 셸 초기화 파일에 비밀번호를 등록하지 않는다.

## 5. 여러 환경 사용하기

| 명령 (`python3 scripts/mssql.py` 뒤에 추가) | 동작 |
|---|---|
| `list` 또는 `status` | 저장된 프로필 별칭 확인. `status`는 실행 도구도 점검한다. |
| `add demo` | 별도 프로필 등록 |
| `edit dev` | 기존 프로필을 열고 접속 정보, 인증서 설정, 비밀번호를 다시 입력해 암호화 |
| `remove dev` | 별칭을 직접 입력해 확인한 뒤 해당 암호화 파일 삭제 |
| `query dev -d SampleApp -i ./report.sql` | 같은 서버의 지정한 DB에서 UTF-8 SQL 파일 실행 |

등록·수정·삭제·잠금 해제는 사용자가 터미널에서 직접 진행한다. 자세한 사용법은 [쿼리 예시](references/sqlcmd.md)와 [문제 해결](references/troubleshooting.md)을 참고한다.
