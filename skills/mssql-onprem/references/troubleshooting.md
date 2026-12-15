# 연결 문제 해결

| 증상 | 확인할 사항 |
|---|---|
| `MISSING_DEPENDENCY`, 명령을 찾지 못함 | [설치 절차](../README.md)를 확인하고 에이전트가 실행되는 환경에서도 `command -v sqlcmd`와 `sqlcmd '-?'`를 확인한다. |
| `NOT_CONFIGURED` | 사용자 터미널에서 `python3 scripts/mssql.py init`으로 등록한다. 기존 별칭은 `list`로 확인한다. |
| `LOCKED` | 해당 별칭으로 `unlock`을 실행한다. 캐시는 프로필마다 다르며 시간이 지나면 만료된다. |
| `GPG_ERROR`, `No agent running`, pinentry 입력창이 뜨지 않음 | 사용자 터미널에서 아래 점검을 실행한다. CLI와 에이전트가 같은 사용자, GPG 홈, 에이전트 소켓에 접근하는지 확인한다. 암호 입력을 취소했거나 파일이 손상된 경우도 확인한다. |
| `UNSAFE_PATH` | 본인 소유의 실제 디렉터리와 일반 파일인지 확인한다. 프로필 디렉터리는 700, 암호화 파일은 600을 사용한다. |
| 인증서 검증 실패 | 서버 이름과 인증서의 호스트 이름, 신뢰할 CA를 먼저 확인한다. 승인된 자체 서명 환경에서만 프로필을 `edit`하여 해당 서버의 인증서 검증 생략을 선택한다. |
| 로그인 실패, DB를 열 수 없음 | `test PROFILE`로 기본 DB를 확인하고 해당 계정의 접근 권한을 확인한다. 인증 정보가 바뀌었으면 사용자 터미널에서 `edit PROFILE`을 실행한다. |

```bash
install -d -m 700 "${GNUPGHOME:-$HOME/.gnupg}"
export GPG_TTY="$(tty)"
gpgconf --launch gpg-agent
gpg-connect-agent 'GETINFO pid' /bye
gpgconf --list-dirs agent-socket
```

터미널에서만 성공한다면 에이전트 실행 환경의 파일·소켓·네트워크 접근 제한과 PATH를 점검한다. 로그에 암호화 파일의 내용, 전체 환경 변수, 비밀번호를 붙이지 않는다.
