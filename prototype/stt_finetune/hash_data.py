"""71418 학습·평가 데이터 해시 (prepare_aihub.py·filter_segments.py·check_pairs.py 결과 기준). 표준 라이브러리만 씀.

  python hash_data.py ~/data/aihub/71418

- manifest 파일 sha256 (원본 바이트)
- 내용 해시: manifest 순서대로 "id\twav sha256\n"을 이어 붙인 것의 sha256
- 평가 300구간: eval_local.sample(validation manifest.clean.jsonl, per_level=60, seed=0)과 같은 방식
"""
import hashlib, json, random, sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(sys.argv[1])
LEVELS = ["IG", "TL", "TM", "TH", "NA"]


def file_sha(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def content_hash(split_dir: Path, rows: list[dict]) -> str:
    h = hashlib.sha256()
    for r in rows:
        h.update(f"{r['id']}\t{file_sha(split_dir / r['audio'])}\n".encode())
    return h.hexdigest()


def load(p: Path) -> list[dict]:
    return [json.loads(l) for l in p.read_text(encoding="utf-8").splitlines()]


def sample(rows: list[dict], per_level: int, seed: int) -> list[dict]:
    by = defaultdict(list)
    for r in rows:
        by[r["level"]].append(r)
    rng = random.Random(seed)
    return [r for lv in LEVELS for r in rng.sample(by[lv], min(per_level, len(by[lv])))]


out = {}
for split in ["training", "validation"]:
    m = ROOT / split / "manifest.clean.jsonl"
    rows = load(m)
    out[split] = {"manifest": f"{split}/manifest.clean.jsonl", "manifest_sha256": file_sha(m), "segments": len(rows),
                  "hours": round(sum(r["duration"] for r in rows) / 3600, 1),
                  "speakers": len({r["speaker"] for r in rows})}
    print(split, out[split], flush=True)

ev = sample(load(ROOT / "validation" / "manifest.clean.jsonl"), 60, 0)
ids = "".join(r["id"] + "\n" for r in ev).encode()
out["eval300"] = {"rule": "validation manifest.clean.jsonl, per_level 60, seed 0 (eval_local.sample)", "segments": len(ev),
                  "ids_sha256": hashlib.sha256(ids).hexdigest(),
                  "content_sha256": content_hash(ROOT / "validation", ev),
                  "hours": round(sum(r["duration"] for r in ev) / 3600, 2),
                  "speakers": len({r["speaker"] for r in ev})}
print("eval300", out["eval300"], flush=True)

tr = load(ROOT / "training" / "manifest.clean.jsonl")
out["training"]["content_sha256"] = content_hash(ROOT / "training", tr)
ev_spk = {r["speaker"] for r in load(ROOT / "validation" / "manifest.clean.jsonl")}
out["training"]["speaker_overlap_with_validation"] = len({r["speaker"] for r in tr} & ev_spk)
print("training", out["training"], flush=True)
print(json.dumps(out, ensure_ascii=False, indent=1))
