# 연결 문제 해결

| 증상 | 조치 |
|---|---|
| `MISSING_DEPENDENCY` | ODBC `sqlcmd '-?'`를 확인합니다. 모듈이 없으면 [설치 안내](../README.md)에 따라 오류에 표시된 setup 명령을 사용하세요. |
| `SETUP_FAILED` | Node.js 22.20.0 이상, npm 레지스트리 접근, 홈 디렉터리 권한을 확인합니다. Windows PowerShell에서는 `npm.cmd run setup`도 가능합니다. |
| `NOT_CONFIGURED` | `node scripts/mssql.mjs list`로 별칭을 확인하고 최초 등록 시 `node scripts/mssql.mjs init dev`를 실행합니다. 이전 GPG 파일만 있는 경우에도 새로 등록하세요. |
| `LOCKED` | OS의 키링 잠금을 해제하고 본인 터미널에서 `node scripts/mssql.mjs unlock dev`로 다시 확인합니다. 세션 접근 권한이 없을 때도 발생할 수 있습니다. |
| `DPAPI_UNAVAILABLE` | [WSL의 Windows 실행 환경](#wsl의-windows-dpapi)을 확인합니다. |
| `DPAPI_ERROR` | 등록 당시의 PC와 Windows 계정인지 확인합니다. 파일이 손상되었거나 다른 계정에서 만든 파일일 수 있습니다. |
| `KEYRING_ERROR` | 에이전트와 등록 터미널의 사용자, OS, 키링 세션을 확인합니다. WSL의 새 기본 프로필에는 키링이 필요 없습니다. |
| `UNSAFE_PATH` | `~/.config/ai-skills/mssql-onprem`과 그 아래 런타임·표시 파일 경로가 심볼릭 링크가 아닌지 확인합니다. Linux와 macOS에서는 본인 소유 디렉터리 700, 표시 파일 600을 사용합니다. |
| 인증서 검증 실패 | 서버 이름과 인증서의 호스트 이름, 신뢰할 CA를 먼저 확인합니다. 승인된 서버에서만 `edit`으로 해당 프로필의 인증서 검증 생략을 허용하세요. |
| 로그인 실패 또는 DB를 열 수 없음 | `test dev`로 기본 DB 연결을 확인합니다. 사용자의 접속 정보가 달라졌으면 본인 터미널에서 `edit dev`를 실행합니다. |

## WSL의 Windows DPAPI

스킬 폴더에서 아래 명령을 실행하세요. DB 접속 정보는 필요 없습니다.

```sh
/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe -NoProfile -NonInteractive -Command 'Write-Output OK'
npm run setup
node scripts/mssql.mjs list
```

- 첫 명령이 실패하면 Windows C 드라이브의 기본 마운트 경로와 [WSL 실행 파일 상호 운용 설정](https://learn.microsoft.com/en-us/windows/wsl/wsl-config#interop-settings)을 확인하세요. 에이전트에서만 실패하면 해당 세션에서 Windows 프로그램 실행이 허용되는지 확인하세요.
- `READY wsl-dpapi`가 나오고 목록에 `dev`가 없다면 `node scripts/mssql.mjs init dev`로 등록하세요. `Store: wsl-dpapi`가 표시됩니다. 이전 등록이 실패했다면 삭제할 항목이 없습니다.
- 등록된 별칭은 처음 선택한 저장소를 유지합니다. 기존 Linux 키링 모듈이 필요하면 `npm run setup -- --keyring`을 실행하세요. 기존 프로필을 유지하면서 전환하려면 `node scripts/mssql.mjs init dev-wsl`로 다른 별칭을 등록하고 `node scripts/mssql.mjs test dev-wsl`로 연결을 확인하세요. 기존 별칭의 `edit`은 저장소를 바꾸지 않습니다.
- 기본 저장소를 사용할 수 없을 때 자동으로 다른 저장소에 기록하지 않습니다. 암호화 파일과 비밀번호를 채팅이나 로그에 붙이지 마세요.

## Linux의 Secret Service

일반 Linux와 WSL에서 예전에 등록한 `secret-service` 프로필은 사용자 D-Bus의 `org.freedesktop.secrets`를 사용합니다. 제공자가 없다면 Ubuntu에서는 `sudo apt-get install gnome-keyring dbus-user-session`, Fedora에서는 `sudo dnf install gnome-keyring`으로 준비할 수 있습니다. 사용자 세션이 시작되도록 새로 로그인하세요. 키링 명령 자체는 `sudo` 없이 실행합니다.

데스크톱 로그인으로 키링이 열리지 않으면 **본인 Bash 터미널**에서 다음 예시로 [GNOME Keyring](https://manpages.ubuntu.com/manpages/noble/en/man1/gnome-keyring-daemon.1.html)을 열 수 있습니다. 첫 실행에서는 로그인 키링의 암호를 정하고 이후에는 같은 암호를 사용합니다. DB 비밀번호와 별개입니다. 셸 추적이 꺼진 상태에서 사용하세요.

```bash
read -rs -p 'Keyring password: ' keyring_password
printf '\n'
if [ -n "$keyring_password" ]; then
  printf '%s' "$keyring_password" | gnome-keyring-daemon --unlock --components=secrets
fi
unset keyring_password
```

로그인 세션에 D-Bus가 없는 경우 `dbus-run-session -- bash`로 별도 터미널 세션을 열 수 있습니다. 그 셸에서 키링 잠금을 해제하고 등록과 에이전트 실행을 모두 진행하세요. 세션 밖에서는 같은 서비스에 접근하지 못할 수 있습니다.

`--session`은 커널 키링을 명시적으로 선택합니다. `KeyRevoked`나 접근 오류가 발생하면 OS별 기본 저장소를 확인하세요. 임시 항목이 만료되어 표시 파일만 남은 경우 원래 세션과 별칭을 확인한 뒤 `node scripts/mssql.mjs remove dev`로 정리하고 다시 등록합니다. 잠긴 키링이나 다른 세션의 프로필을 임의로 삭제하지 마세요.

애플리케이션에서만 실패하면 터미널과 에이전트의 PATH, 키링 접근 권한, DB 네트워크 권한을 비교하세요. 전체 환경 변수, 키링 원문, 비밀번호를 로그나 채팅에 붙이지 마세요.
