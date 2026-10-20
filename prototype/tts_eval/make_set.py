"""TTS 평가 문장 고정 (트랙 C1, 2026-10-20): NPC가 실제로 한 말과 장소 파일의 인사·표현에서 읽을 문장을 뽑는다.

  python make_set.py                                     기본: ../mvp_web/logs/turns.jsonl + ../mvp_web/places/*.json
  python make_set.py --log <원본 체크아웃>/prototype/mvp_web/logs/turns.jsonl

문장마다 NPC·목소리·말 속도(프로토타입 tts_speed와 같게: persona.tts_speed × 난도 배수, 난도는 NPC 기본)와 태그를 붙인다.
태그는 Kokoro가 틀리기 쉬운 경우를 따로 집계하려는 것이다.
  digits   숫자 (가격·전화번호·점수·연도)       price    $ 금액
  markup   *제목* 같은 별표                     hangul   한글
  informal getcha, comin', gonna 같은 구어 철자  long     110자 넘음
  dash     —, ‑ 같은 특수 줄표
고르는 법: 장소 문장 전부 + 로그 문장 중 태그가 있는 것 전부 + 태그 없는 것은 NPC마다 최대 --plain-per-npc개(고정 시드).
목소리 비교판(panel)은 그중 --panel개를 골라 11개 목소리 모두로 읽는다 (목소리 차이만 보려고 속도 1.0).
결과: results/set-v1.jsonl (리포에 올리지 않음 — 플레이 기록에서 나온 문장). 내용 해시를 출력하니 보고서에 적는다.
"""
import argparse
import hashlib
import json
import random
import re
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
MVP = HERE.parent / "mvp_web"
LEVEL_SPEED = {1: 0.85, 2: 1.0, 3: 1.06}   # mvp_web/server.py와 같음

TAGS = {
    "digits": re.compile(r"\d"),
    "price": re.compile(r"\$\s?\d"),
    "markup": re.compile(r"\*[^*]+\*"),
    "hangul": re.compile(r"[가-힣]"),
    "informal": re.compile(r"\b\w+in['’](?!\w)|\b(getcha|gotcha|betcha|gonna|wanna|gotta|kinda|lemme|dunno|ya|y['’]all|ain['’]t)\b", re.I),
    "dash": re.compile(r"[—–‑]"),
}


def tags_of(text: str) -> list[str]:
    out = [k for k, rx in TAGS.items() if rx.search(text)]
    return out + ["long"] if len(text) > 110 else out


def load_npcs(places: Path) -> dict:
    npcs = {}
    for f in sorted(places.glob("*.json")):
        d = json.loads(f.read_text(encoding="utf-8"))
        npc = d.get("npc") or {}
        if not npc.get("id"):
            continue
        ps = npc.get("persona") or {}
        speed = round(float(ps.get("tts_speed", 1.0)) * LEVEL_SPEED[ps.get("level", 2)], 2)
        lines = [g for g in ((d.get("scenario") or {}).get("greetings") or {}).values() if isinstance(g, str) and "{" not in g]
        lines += [p["en"] for p in ps.get("phrases", []) if p.get("en")]
        npcs[npc["id"]] = {"voice": npc.get("tts_voice", "af_heart"), "speed": speed, "place": d["id"], "lines": lines}
    return npcs


def load_log(path: Path) -> list[tuple[str, str, str]]:
    """(npc, 문장, 출처). 같은 문장이 여러 번 나오면 처음 것만."""
    out = []
    for line in path.read_text(encoding="utf-8").splitlines():
        try:
            d = json.loads(line)
        except json.JSONDecodeError:
            continue
        for key, src in (("reply", "log_reply"), ("greeting", "log_greeting")):
            if d.get(key) and d.get("npc"):
                out.append((d["npc"], d[key].strip(), src))
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--log", type=Path, default=MVP / "logs" / "turns.jsonl")
    ap.add_argument("--places", type=Path, default=MVP / "places")
    ap.add_argument("--plain-per-npc", type=int, default=15)
    ap.add_argument("--panel", type=int, default=20)
    ap.add_argument("--seed", type=int, default=20261020)
    ap.add_argument("--out", type=Path, default=HERE / "results" / "set-v1.jsonl")
    a = ap.parse_args()

    npcs = load_npcs(a.places)
    seen, rows = set(), []

    def add(npc, text, src):
        if npc not in npcs or not text or text in seen:
            return
        seen.add(text)
        rows.append({"npc": npc, "voice": npcs[npc]["voice"], "speed": npcs[npc]["speed"], "text": text,
                     "source": src, "tags": tags_of(text)})

    for nid, n in npcs.items():
        for t in n["lines"]:
            add(nid, t, "place")
    plain = defaultdict(list)
    for nid, text, src in load_log(a.log):
        if tags_of(text):
            add(nid, text, src)
        elif text not in seen:
            plain[nid].append((text, src))
    rng = random.Random(a.seed)
    for nid in sorted(plain):
        uniq = list(dict.fromkeys(plain[nid]))
        for text, src in rng.sample(uniq, min(a.plain_per_npc, len(uniq))):
            add(nid, text, src)

    for i, r in enumerate(rows):
        r["id"] = f"s{i:03d}"
    # 목소리 비교판: 태그 있는 문장 절반, 없는 문장 절반 (한글·별표는 목소리와 무관한 문제라 뺌)
    tagged = [r for r in rows if r["tags"] and not {"hangul", "markup"} & set(r["tags"])]
    untagged = [r for r in rows if not r["tags"]]
    for r in rng.sample(tagged, min(a.panel // 2, len(tagged))) + rng.sample(untagged, min(a.panel - a.panel // 2, len(untagged))):
        r["panel"] = True

    a.out.parent.mkdir(exist_ok=True)
    body = "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows)
    a.out.write_text(body, encoding="utf-8")
    by_tag = defaultdict(int)
    for r in rows:
        for t in r["tags"] or ["plain"]:
            by_tag[t] += 1
    by_src = defaultdict(int)
    for r in rows:
        by_src[r["source"]] += 1
    print(f"{a.out}  문장 {len(rows)}개, 비교판 {sum(r.get('panel', False) for r in rows)}개")
    print("출처:", dict(by_src))
    print("태그:", dict(sorted(by_tag.items(), key=lambda x: -x[1])))
    print("NPC:", {k: sum(r['npc'] == k for r in rows) for k in npcs})
    print("sha256:", hashlib.sha256(body.encode("utf-8")).hexdigest()[:16])


if __name__ == "__main__":
    main()
