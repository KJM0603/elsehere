"""Groq 키가 없을 때 임시로 쓰는 공급자. 이 PC에 로그인된 Claude Code CLI의 비대화 모드(-p)로
NPC 대사와 피드백을 만든다. API 키 대신 사용자의 Claude 계정 사용량을 쓰고, 호출마다 CLI를
새로 띄워 Groq보다 느리다. 서비스용이 아니라 키를 받기 전 실제 대화를 확인하는 용도다.
"""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time

# CLI가 저장소의 지침 파일·MCP 서버를 읽지 않도록 빈 폴더에서 실행한다.
WORK_DIR = Path(tempfile.gettempdir()) / "language-town-claude-cli"


class CliError(Exception):
    """CLI 호출 실패. 값은 화면이 원인을 안내하는 오류 코드다."""


def executable():
    """claude 실행 파일 경로. npm 설치는 .cmd 래퍼 대신 안쪽 claude.exe를 직접 부른다
    (.cmd를 거치면 줄바꿈이 든 인자가 깨진다)."""
    if os.environ.get("CLAUDE_CLI_PATH"):
        return os.environ["CLAUDE_CLI_PATH"]
    found = shutil.which("claude")
    if not found:
        return None
    native = Path(found).parent / "node_modules" / "@anthropic-ai" / "claude-code" / "bin" / "claude.exe"
    return str(native) if native.exists() else found


def available():
    return executable() is not None


def model_name():
    return os.environ.get("CLAUDE_CLI_MODEL", "haiku")


def _prompt_parts(messages):
    """채팅 메시지를 시스템 지시문과 대화 기록 글로 바꾼다."""
    system = "\n\n".join(m["content"] for m in messages if m["role"] == "system")
    labels = {"assistant": "You", "user": "Learner"}
    transcript = "\n".join(f"{labels[m['role']]}: {m['content']}"
                           for m in messages if m["role"] != "system")
    return system, transcript + "\n\nRespond with only the JSON object described above."


def complete(messages, timeout):
    """CLI를 한 번 실행해 (모델 답 글, 토큰 사용량, 지연 ms, 모델 이름)을 돌려준다."""
    path = executable()
    if not path:
        raise CliError("claude_cli_not_installed")
    system, prompt = _prompt_parts(messages)
    WORK_DIR.mkdir(exist_ok=True)
    command = [path, "-p", "--output-format", "json", "--model", model_name(), "--max-turns", "1",
               "--tools", "", "--strict-mcp-config", "--no-session-persistence",
               "--disable-slash-commands", "--system-prompt", system]
    # 생각(thinking)을 끄면 짧은 대사의 모델 시간이 약 6초에서 1초 안쪽으로 준다.
    env = {**os.environ, "MAX_THINKING_TOKENS": "0"}
    started = time.monotonic()
    try:
        completed = subprocess.run(command, input=prompt, capture_output=True, text=True,
                                   encoding="utf-8", timeout=timeout, cwd=WORK_DIR, env=env,
                                   check=False)
    except subprocess.TimeoutExpired:
        raise CliError("provider_unreachable") from None
    except OSError:
        raise CliError("claude_cli_not_installed") from None
    latency_ms = round((time.monotonic() - started) * 1000)
    try:
        result = json.loads(completed.stdout)
    except ValueError:
        raise CliError("provider_cli_failed") from None
    if result.get("is_error"):
        message = str(result.get("result", ""))
        if "authenticate" in message.lower() or "login" in message.lower():
            raise CliError("claude_cli_login_required")
        raise CliError("provider_cli_failed")
    usage = result.get("usage") or {}
    tokens = None
    if isinstance(usage.get("input_tokens"), int) and isinstance(usage.get("output_tokens"), int):
        tokens = {"prompt": usage["input_tokens"] + usage.get("cache_read_input_tokens", 0),
                  "completion": usage["output_tokens"]}
    models = list((result.get("modelUsage") or {}).keys())
    return str(result.get("result", "")), tokens, latency_ms, (models[0] if models else model_name())
