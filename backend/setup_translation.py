"""Download and load the optional local English/Korean translation checkpoint."""
from backend import translation


if __name__ == "__main__":
    try:
        translation.warmup(local_only=True)
    except OSError:
        translation.warmup(local_only=False)
    print("TRANSLATION_MODEL_READY " + translation.MODEL, flush=True)
