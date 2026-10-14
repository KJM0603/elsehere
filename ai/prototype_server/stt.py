"""로컬 다국어 음성 인식(faster-whisper). 한국어·영어를 섞은 짧은 발화를 언어 선택 없이 전사한다.

40번 Unity 프로토타입의 backend/stt.py를 웹 프로토타입 서버로 옮겼다. 음성은 저장하지 않는다.
앞 문맥 프롬프트로 섞어 쓰기를 유도하면 "라떼"를 "latte"로 바꿔 적어 사용자가 한 말과 달라지므로 쓰지 않는다.
"""
from io import BytesIO
import importlib.util
import os
from pathlib import Path
import threading
import time

ROOT = Path(__file__).resolve().parents[2]
MODEL_CACHE = ROOT / "artifacts" / "stt-models"
LOCK = threading.Lock()
_model = None

MIN_SECONDS = 0.3
MAX_SECONDS = 30


def available():
    return importlib.util.find_spec("faster_whisper") is not None


def ready():
    return _model is not None


def model_name():
    return os.environ.get("STT_MODEL", "large-v3-turbo")


def warmup():
    if not available():
        raise RuntimeError("stt_not_installed")
    from faster_whisper import WhisperModel

    global _model
    with LOCK:
        if _model is None:
            MODEL_CACHE.mkdir(parents=True, exist_ok=True)
            _model = WhisperModel(model_name(), device=os.environ.get("STT_DEVICE", "auto"),
                                  compute_type=os.environ.get("STT_COMPUTE_TYPE", "int8"),
                                  download_root=str(MODEL_CACHE))


def transcribe(audio_bytes):
    if not available():
        raise RuntimeError("stt_not_installed")
    from faster_whisper import decode_audio

    started = time.monotonic()
    try:
        samples = decode_audio(BytesIO(audio_bytes), sampling_rate=16000)
    except Exception as error:
        raise ValueError("invalid_audio") from error
    duration = len(samples) / 16000
    if duration < MIN_SECONDS or duration > MAX_SECONDS:
        raise ValueError("audio_duration_out_of_range")

    warmup()
    with LOCK:
        segments, info = _model.transcribe(
            samples, language=None, task="transcribe", multilingual=True, beam_size=1,
            condition_on_previous_text=False, vad_filter=True)
        transcript = " ".join(segment.text.strip() for segment in segments).strip()
    return {"text": transcript[:1000], "language": info.language,
            "durationSeconds": round(duration, 2),
            "latencyMs": round((time.monotonic() - started) * 1000)}
