"""AI 워커 설정. 모두 환경 변수로 바꾼다 (GMS가 오면 주소·키·모델 이름만 바꾸고 Spring은 그대로)."""
import os
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]   # 저장소 최상위 (개발할 때 .env를 여기서 읽음)

# 역할별 기본 모델 (Groq). 프로토타입(prototype/mvp_web)에서 측정해 고른 것
DEFAULT_MODELS = {
    "npc": "qwen/qwen3.8-27b", "intent": "qwen/qwen3.8-27b", "guard": "qwen/qwen3.8-27b",
    "translate": "openai/gpt-oss-20b", "hint": "openai/gpt-oss-20b",
    "feedback": "openai/gpt-oss-120b", "memory": "openai/gpt-oss-120b",
    "stt": "whisper-large-v3-turbo",
}
DEFAULT_FALLBACK = "qwen/qwen3.8-27b=openai/gpt-oss-20b,openai/gpt-oss-20b=openai/gpt-oss-120b,openai/gpt-oss-120b=openai/gpt-oss-20b"


def load_dotenv(path: Path = ROOT / ".env"):
    """개발용: 저장소 루트 .env를 읽어 비어 있는 환경 변수만 채운다 (배포에서는 컨테이너 환경 변수를 씀)."""
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def parse_pairs(text: str) -> dict[str, str]:
    """'a=b,c=d' → {'a': 'b', 'c': 'd'}"""
    return dict(p.split("=", 1) for p in (x.strip() for x in text.split(",")) if "=" in p)


@dataclass
class Settings:
    token: str                                   # Spring과 공유하는 내부 토큰 (X-Internal-Token)
    base_url: str = "https://api.groq.com/openai/v1"
    api_key: str = ""
    models: dict[str, str] = field(default_factory=lambda: dict(DEFAULT_MODELS))
    fallback: dict[str, str] = field(default_factory=lambda: parse_pairs(DEFAULT_FALLBACK))
    call_timeout_s: float = 8.0                  # 모델 호출 하나의 상한. 넘으면 끊고 재시도·대체 모델
    exhausted_skip_s: float = 600.0              # 하루 한도에 걸린 모델은 이만큼 건너뜀
    retry_pause_s: float = 1.0                   # 429/5xx 뒤 재시도 전에 쉬는 시간 (retry-after가 있으면 그것, 최대 5초)
    kokoro_model: str = ""                       # 비어 있으면 음성 합성 없음 (tts: false로 알림)
    kokoro_voices: str = ""
    tts_chunk_budget_s: float = 2.5              # NPC 대답 한 조각의 합성이 이보다 늦으면 tts: false
    audio_ttl_s: float = 600.0                   # 스트림 음성 조각 보관 시간 (GET /v1/audio/{id})

    @classmethod
    def from_env(cls) -> "Settings":
        load_dotenv()
        e = os.environ
        token = e.get("AI_WORKER_TOKEN", "")
        if not token:
            raise RuntimeError("AI_WORKER_TOKEN이 없습니다. Spring과 같은 값을 환경 변수(또는 저장소 루트 .env)에 넣으세요.")
        api_key = e.get("LLM_API_KEY") or e.get("GROQ_API_KEY") or e.get("GROK_API_KEY") or ""   # GROK: 예전 .env 철자
        if not api_key:
            raise RuntimeError("모델 API 키가 없습니다. 환경 변수(또는 저장소 루트 .env)에 LLM_API_KEY나 GROQ_API_KEY를 넣으세요.")
        models = {role: e.get(f"MODEL_{role.upper()}", m) for role, m in DEFAULT_MODELS.items()}
        return cls(
            token=token,
            base_url=e.get("LLM_BASE_URL", cls.base_url).rstrip("/"),
            api_key=api_key,
            models=models,
            fallback=parse_pairs(e.get("MODEL_FALLBACK", DEFAULT_FALLBACK)),
            call_timeout_s=float(e.get("CALL_TIMEOUT_S", cls.call_timeout_s)),
            kokoro_model=e.get("KOKORO_MODEL", ""),
            kokoro_voices=e.get("KOKORO_VOICES", ""),
            tts_chunk_budget_s=float(e.get("TTS_CHUNK_BUDGET_S", cls.tts_chunk_budget_s)),
        )
