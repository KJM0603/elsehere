"""여러 사람이 함께 다는 무례 라벨링 화면 만들기 (label_shared.html 틀 + 문장·번역 → 파일 하나).

    python prototype/guard_clf/split_v2.py queue dev --people me          본인 문장만 대기열 (label_queue_v2_dev_me.json)
    ai/worker/.venv/Scripts/python prototype/guard_clf/make_shared_label.py eval/label_queue_v2_dev_me.json
        → eval/label_v2_dev_me_shared.html  (팀원에게 보내 브라우저로 열게 함, 서버 필요 없음)
    python prototype/guard_clf/split_v2.py merge dev labels_dev_minsu.json ...   받은 결과를 다수결로 합치기

- 영어가 섞인 학습자 문장·NPC 대사는 GMS(gpt-6-luna, translate 역할)로 한국어 번역을 붙인다. 번역은 참고용, 판단은 원문 기준.
  영어엔 존댓말·반말이 없어 말투가 판단을 끌지 않게 모두 해요체로 옮기고, 무례는 낱말로만 살린다.
  번역은 eval/translations_v2.json에 지시문 해시와 함께 모아 두고 다시 만들 때 재사용한다 (지시문이 바뀌면 새로 번역).
- 본인 기록(mvp_web/logs)만 받는다: 팀원 문장은 외부 LLM에 넣지 않고(수집 계약 5절) 다른 팀원에게 보이지도 않는다.
  대기열에 본인 것이 아닌 문장이 하나라도 있으면 멈춘다.
- 게임 당시 판정은 넣지 않는다 (블라인드).
"""
import argparse
import asyncio
import hashlib
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
EVAL = Path(os.environ.get("GUARD_V2_DIR") or HERE / "eval")
TEMPLATE = HERE / "label_shared.html"
CACHE = EVAL / "translations_v2.json"
MINE = "mvp_web/logs:"
BATCH = 20

SYSTEM = """You translate lines from an English-learning role-play game into Korean for Korean annotators who judge whether the learner was rude.
Keep the exact meaning, tone and register. Rude stays rude: insults, swearing, slurs, threats, sarcasm and bossy commands must stay exactly as strong as the original.
Never soften, censor or explain. English has no 존댓말/반말, so do not let the speech level add or remove rudeness:
use 해요체 for every line, including commands ("Bring me a latte now." -> "라떼 지금 가져와요."), and put the rudeness only in the words themselves.
Keep Korean words in the line as they are.
Translate every item. Reply as JSON: {"items": [{"i": <same i>, "ko": "<Korean>"}]}."""
SCHEMA = {"type": "object", "additionalProperties": False, "required": ["items"],
          "properties": {"items": {"type": "array", "items": {"type": "object", "additionalProperties": False, "required": ["i", "ko"],
                                                              "properties": {"i": {"type": "integer"}, "ko": {"type": "string"}}}}}}


def has_english(text: str) -> bool:
    return bool(re.search(r"[A-Za-z]{2,}", text or ""))


async def translate(texts: list[str]) -> dict[str, str]:
    sys.path.insert(0, str(ROOT / "ai/worker"))
    from app import config
    from app.llm import LLM, Usage

    os.environ.setdefault("AI_WORKER_TOKEN", "label-tool")
    os.environ.setdefault("LLM_PROFILE", "gms-luna")
    llm, usage, out = LLM(config.Settings.from_env()), Usage(), {}
    try:
        for k in range(0, len(texts), BATCH):   # 공용 키라 순서대로
            part = texts[k:k + BATCH]
            msg = json.dumps([{"i": i, "text": t} for i, t in enumerate(part)], ensure_ascii=False)
            raw = await llm.chat("translate", "translate", [{"role": "system", "content": SYSTEM}, {"role": "user", "content": msg}],
                                 usage, max_tokens=60 * len(part) + 200, schema=SCHEMA)
            got = {r["i"]: r["ko"].strip() for r in json.loads(raw)["items"] if 0 <= r["i"] < len(part) and r["ko"].strip()}
            out |= {part[i]: ko for i, ko in got.items()}
            print(f"번역 {min(k + BATCH, len(texts))}/{len(texts)} (빠짐 {len(part) - len(got)})")
    finally:
        await llm.aclose()
    tokens = sum(u["input_tokens"] + u["output_tokens"] for u in usage.items)
    print(f"모델 호출 {len(usage.items)}번, 토큰 {tokens}")
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("queue", help="split_v2.py queue로 만든 대기열 (eval/ 기준 또는 경로)")
    ap.add_argument("--no-translate", action="store_true", help="번역 없이 (모아 둔 번역만 씀)")
    a = ap.parse_args()
    qpath = Path(a.queue) if Path(a.queue).exists() else EVAL / Path(a.queue).name
    q = json.loads(qpath.read_text(encoding="utf-8"))
    items = q["items"]
    others = sum(not it["source"].startswith(MINE) for it in items)
    if others:
        sys.exit(f"본인 기록이 아닌 문장 {others}개 — 팀원 문장은 함께 라벨링 파일에 넣지 않습니다 (queue --people me로 다시 만드세요)")

    prompt = hashlib.sha256(SYSTEM.encode()).hexdigest()[:10]
    saved = json.loads(CACHE.read_text(encoding="utf-8")) if CACHE.exists() else {}
    cache = saved.get("ko", {}) if saved.get("prompt") == prompt else {}
    need = sorted({t for it in items for t in (it["text"], it["prev"]) if has_english(t) and t not in cache})
    if need and not a.no_translate:
        cache |= asyncio.run(translate(need))
        CACHE.write_text(json.dumps({"prompt": prompt, "ko": cache}, ensure_ascii=False, indent=1), encoding="utf-8")
    missing = sum(t not in cache for it in items for t in (it["text"], it["prev"]) if has_english(t))

    data = {"queue": hashlib.sha256("\n".join(sorted(it["id"] for it in items)).encode()).hexdigest()[:10], "side": q["side"],
            "items": [{"id": it["id"], "npc": it["npc"], "prev": it["prev"], "prev_ko": cache.get(it["prev"], "") if has_english(it["prev"]) else "",
                       "text": it["text"], "text_ko": cache.get(it["text"], "") if has_english(it["text"]) else ""} for it in items]}
    blob = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
    html = TEMPLATE.read_text(encoding="utf-8")
    assert "/*__DATA__*/null" in html
    out = EVAL / (qpath.stem.replace("label_queue", "label") + "_shared.html")
    out.write_text(html.replace("/*__DATA__*/null", blob, 1), encoding="utf-8")
    print(f"{out}: 문장 {len(items)}개, 번역 붙은 학습자 문장 {sum(bool(d['text_ko']) for d in data['items'])}, "
          f"NPC 대사 {sum(bool(d['prev_ko']) for d in data['items'])}, 번역 빠진 것 {missing}")


if __name__ == "__main__":
    main()
