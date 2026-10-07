"""Optional offline English/Korean translation using a local NLLB checkpoint."""
import importlib.util
import os
from pathlib import Path
import threading
import time


ROOT = Path(__file__).resolve().parents[1]
os.environ.setdefault("HF_HOME", str(ROOT / "artifacts" / "hf-cache"))
MODEL = "facebook/nllb-200-distilled-600M"
LOCK = threading.Lock()
_tokenizer = None
_model = None


def available():
    return importlib.util.find_spec("transformers") is not None and importlib.util.find_spec("torch") is not None


def ready():
    return _model is not None


def warmup(local_only=True):
    if not available():
        raise RuntimeError("translation_dependencies_not_installed")
    from transformers import AutoModelForSeq2SeqLM, AutoTokenizer
    import torch

    global _model, _tokenizer
    with LOCK:
        if _model is None:
            torch.set_num_threads(min(4, os.cpu_count() or 1))
            tokenizer = AutoTokenizer.from_pretrained(MODEL, local_files_only=local_only,
                                                       src_lang="eng_Latn")
            model = AutoModelForSeq2SeqLM.from_pretrained(MODEL, local_files_only=local_only)
            model.eval()
            _tokenizer, _model = tokenizer, model


def translate(value, source_language):
    if source_language not in ("en", "ko") or not value.strip() or len(value) > 1000:
        raise ValueError("invalid_translation_request")
    if not ready():
        raise RuntimeError("translation_not_ready")
    import torch

    started = time.monotonic()
    with LOCK:
        _tokenizer.src_lang = "eng_Latn" if source_language == "en" else "kor_Hang"
        target = "kor_Hang" if source_language == "en" else "eng_Latn"
        encoded = _tokenizer(value, return_tensors="pt", truncation=True, max_length=512)
        with torch.inference_mode():
            generated = _model.generate(**encoded, forced_bos_token_id=_tokenizer.convert_tokens_to_ids(target),
                                        max_new_tokens=128, num_beams=2)
        result = _tokenizer.batch_decode(generated, skip_special_tokens=True)[0].strip()
    if not result:
        raise RuntimeError("translation_failed")
    return {"text": result[:1000], "provider": "nllb", "hint": None,
            "usage": None, "estimatedCostUsd": None,
            "latencyMs": round((time.monotonic() - started) * 1000, 1)}
