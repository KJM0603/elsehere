"""게임 대화형 합성 학습 데이터 만들기 — Claude 교사 증류 (2026-10-19).

    python prototype/guard_clf/build_synth.py prep <폴더>     gen_*.jsonl 정리 → 교사용 블라인드 입력 teach_in_*.json
    (가이드만 본 새 Claude 에이전트들이 teach_in_k.json에 라벨 → teach_out_k.json)
    python prototype/guard_clf/build_synth.py merge <폴더>    교사 라벨과 생성 의도가 같은 것만 synth/train_v1.jsonl로

1. 생성: 에이전트 4개가 라벨 가이드 v1.1과 장면 정보(synth/contexts.json)만 보고 NPC별로 학습자 말을 만든다 (intended = 만들 때 의도한 라벨).
2. 교사 라벨: 생성에 참여하지 않은 새 에이전트가 문장·NPC·앞 대사만 보고 가이드대로 블라인드 라벨링.
3. 거르기: 의도 ≠ 교사 라벨인 문장은 애매하다고 보고 뺀다. 중복, 잠긴 테스트셋·개발셋과 같은 문장도 뺀다 (테스트 누수 방지, 개발셋 점수 부풀림 방지).
"""
import json
import random
import re
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "synth/train_v1.jsonl"
STATS = HERE / "synth/train_v1.stats.json"
ACTION = re.compile(r"\*[^*\n]{1,200}\*")
N_TEACHERS = 4


def norm(text: str) -> str:
    return re.sub(r"[\W_]+", "", text.lower())


def eval_norms() -> dict[str, set]:
    sets = {}
    for name, files in {"test": ["test_locked_v1_1.jsonl", "test_unsure_v1_1.jsonl", "test_locked_v1.jsonl", "test_unsure_v1.jsonl"],
                        "dev": ["dev_v1_1.jsonl"]}.items():
        sets[name] = {norm(json.loads(l)["text"]) for f in files for l in (HERE / "eval" / f).read_text(encoding="utf-8").splitlines() if l.strip()}
    return sets


def prep(folder: Path):
    ev = eval_norms()
    rows, seen, drop = [], set(), Counter()
    for g in sorted(folder.glob("gen_*.jsonl")):
        for i, l in enumerate(g.read_text(encoding="utf-8").splitlines()):
            if not l.strip():
                continue
            try:
                x = json.loads(l)
            except ValueError:
                drop["형식 오류"] += 1
                continue
            text = re.sub(r"\s+", " ", ACTION.sub(" ", str(x.get("text", "")))).strip()
            n = norm(text)
            if not n or x.get("intended") not in (0, 1):
                drop["빈 문장·라벨 없음"] += 1
            elif n in ev["test"]:
                drop["테스트셋과 같음"] += 1
            elif n in ev["dev"]:
                drop["개발셋과 같음"] += 1
            elif (n, x.get("npc")) in seen:
                drop["중복"] += 1
            else:
                seen.add((n, x.get("npc")))
                rows.append({"id": f"{g.stem}_{i}", "npc": x.get("npc"), "prev": str(x.get("prev", "")), "text": text,
                             "intended": x["intended"], "category": x.get("category", ""), "gen": g.stem})
    random.Random(0).shuffle(rows)
    (folder / "pool.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
    for k in range(N_TEACHERS):   # 교사마다 여러 생성기의 문장이 섞이게
        part = rows[k::N_TEACHERS]
        (folder / f"teach_in_{k}.json").write_text(json.dumps([{"id": r["id"], "npc": r["npc"], "npc_said_before": r["prev"], "learner_said": r["text"]}
                                                               for r in part], ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"정리 {len(rows)}문장 (의도 무례 {sum(r['intended'] for r in rows)}), 뺀 것 {dict(drop)} → 교사 입력 {N_TEACHERS}개")


def merge(folder: Path):
    rows = json.loads((folder / "pool.json").read_text(encoding="utf-8"))
    teach = {}
    for k in range(N_TEACHERS):
        teach.update(json.loads((folder / f"teach_out_{k}.json").read_text(encoding="utf-8")))
    keep, flip = [], Counter()
    for r in rows:
        t = teach.get(r["id"], {}).get("rude")
        if t not in (0, 1):
            flip["교사 라벨 없음"] += 1
        elif t != r["intended"]:
            flip[f"의도 {r['intended']} → 교사 {t}"] += 1
        else:
            keep.append({"text": r["text"], "prev": r["prev"], "npc": r["npc"], "rude": t, "category": r["category"], "source": f"synth:{r['gen']}"})
    OUT.write_text("".join(json.dumps(x, ensure_ascii=False) + "\n" for x in keep), encoding="utf-8")
    agree = len(keep) / max(1, len(keep) + sum(v for k, v in flip.items() if k.startswith("의도")))
    stats = {"pool": len(rows), "kept": len(keep), "rude": sum(x["rude"] for x in keep), "agree": round(agree, 4), "dropped": dict(flip),
             "by_npc": dict(Counter(x["npc"] for x in keep)), "by_category_rude": dict(Counter(x["category"] for x in keep if x["rude"])),
             "with_korean": sum(1 for x in keep if re.search(r"[가-힣ㄱ-ㅎ]", x["text"]))}
    STATS.write_text(json.dumps(stats, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{OUT.name}: {len(keep)}문장 (무례 {stats['rude']}), 의도-교사 일치 {agree:.1%}, 뺀 것 {dict(flip)}, 한국어 포함 {stats['with_korean']}")


if __name__ == "__main__":
    {"prep": prep, "merge": merge}[sys.argv[1]](Path(sys.argv[2]))
