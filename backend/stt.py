"""Optional local multilingual speech recognition for short WebGL utterances."""
from io import BytesIO
import importlib.util
import os
from pathlib import Path
import threading
import time


ROOT = Path(__file__).resolve().parents[1]
MODEL_CACHE = ROOT / "artifacts" / "stt-models"
LOCK = threading.Lock()
_model = None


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
    if duration < 0.3 or duration > 30:
        raise ValueError("audio_duration_out_of_range")

    warmup()
    with LOCK:
        segments, info = _model.transcribe(samples, language=None, task="transcribe",
                                           multilingual=True, beam_size=1,
                                           condition_on_previous_text=False)
        transcript = " ".join(segment.text.strip() for segment in segments).strip()
    return {"text": transcript[:1000], "language": info.language,
            "durationSeconds": round(duration, 2),
            "latencyMs": round((time.monotonic() - started) * 1000, 1)}
