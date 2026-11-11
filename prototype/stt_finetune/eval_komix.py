"""한국어 섞은 STT LoRA 평가 (S15P31A305-791). 서비스와 같은 조건(ko 고정·beam 5·장면 단어·직전 NPC 대사·메아리 거르기)으로 받아 적는다.

  python eval_komix.py --kit ~/stt/komix_eval --model checkpoints/turbo-komix/ct2 --name turbo-komix

평가 묶음(--kit, 저장소 밖): mine/(사용자 본인 dev 녹음 wav·meta.txt), dev264/(개발용 녹음·index.json), refs.private.jsonl(대본),
ko/(합성 한국어), analyze_scripts.py(채점), stt_old.py(지금 워커)·stt_new.py(-787 끝말 판), speech-words.json, ko_ids.json(본인 한국어 22개).
--heldout 은 71260에서 떼어 둔 한국어 확인용 목록.
결과 문장은 <kit>/results/<이름>.private.jsonl 에만 쓰고 화면에는 집계만 낸다 — 팀원 문장을 출력하지 않기 위해서다.
"""
import argparse, importlib.util, json, re, sys, wave
from pathlib import Path

import numpy as np

DEV_TOWN = ["Maple Town", "Corner Cafe", "Maple House", "Maple Bakery", "Little Arcade", "Paper & Leaf Books", "Home & Living",
            "Leaf Tea Room", "Maple Diner", "Town Bank", "Suds Laundromat", "Bloom Flowers", "Main St. Barber"]
DEV_CAFE = ["Americano", "Iced Americano", "Hot Americano", "latte", "soy latte", "cappuccino", "espresso", "orange juice", "soy milk",
            "oat milk", "muffin", "croissant", "for here", "to go"]
DEV_WORDS = ["김싸피", "Mia", "Leo", "Nora", *DEV_TOWN, *DEV_CAFE]   # -787 측정과 같은 개발용 장면
DEV_LINE = "Hi there! What can I get for you today?"
HANGUL = re.compile(r"[가-힣]")


def load_audio(path):
    if path.suffix == ".wav":
        with wave.open(str(path)) as w:
            assert w.getframerate() == 16000 and w.getnchannels() == 1 and w.getsampwidth() == 2
            return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
    import av   # webm(게임 녹음): faster-whisper의 디코더가 PyAV 버전과 안 맞는 환경이 있어 직접 푼다
    resampler, chunks = av.AudioResampler(format="s16", layout="mono", rate=16000), []
    with av.open(str(path)) as c:
        for frame in c.decode(audio=0):
            chunks += [f.to_ndarray().reshape(-1) for f in resampler.resample(frame)]
        chunks += [f.to_ndarray().reshape(-1) for f in resampler.resample(None)]
    return np.concatenate(chunks).astype(np.float32) / 32768


def load_module(path):
    spec = importlib.util.spec_from_file_location(path.stem, path)
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
    return m


def hangul_ratio(text):
    letters = re.findall(r"[가-힣A-Za-z]", text)
    return sum(1 for c in letters if "가" <= c <= "힣") / len(letters) if letters else 0.0


def cer(ref, hyp):
    r, h = re.sub(r"[^가-힣a-z0-9]", "", ref.lower()), re.sub(r"[^가-힣a-z0-9]", "", hyp.lower())
    prev = list(range(len(h) + 1))
    for i, a in enumerate(r, 1):
        cur = [i]
        for j, b in enumerate(h, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a != b)))
        prev = cur
    return prev[-1], len(r)


def items(kit, heldout):
    """(묶음, 이름, 오디오 경로, 정답 또는 None, 장면 단어, 직전 NPC 대사)"""
    lines = (kit / "mine/meta.txt").read_text(encoding="utf-8").splitlines()
    names = json.loads(lines[lines.index("@@NPCS") + 1])
    speech = json.loads((kit / "speech-words.json").read_text(encoding="utf-8"))
    place_of = {code: p for p in speech["places"] for code in p["npcs"]}
    ko_ids = set(json.loads((kit / "ko_ids.json").read_text(encoding="utf-8")))
    for r in (json.loads(x) for x in lines if x.startswith('{"id"')):
        words = ["김싸피"]   # 워커 SpeechWords와 같은 순서: 닉네임 → NPC → 같은 장소 NPC → 마을 → 메뉴
        place = place_of.get(r["code"])
        if r["npc"]:
            words.append(r["npc"])
            if place:
                words += [names[c] for c in place["npcs"] if c != r["code"] and c in names]
        words += speech["town"]
        if r["npc"] and place:
            words += place["words"]
        yield ("user_ko" if r["id"] in ko_ids else "user_other"), str(r["id"]), kit / "mine/wav" / r["key"], None, words, r["line"] or ""
    refs = {(r["speaker"], r["prompt"]): r for r in map(json.loads, (kit / "refs.private.jsonl").read_text(encoding="utf-8").splitlines())}
    for e in json.loads((kit / "dev264/index.json").read_text(encoding="utf-8")):
        ref = refs.get((e["speaker"], e["prompt"]))
        if ref:
            kind = "mixed" if HANGUL.search(ref["text"]) else "english"
            yield kind, f'{e["speaker"]}/{e["prompt"]}', kit / "dev264" / e["file"], ref, DEV_WORDS, DEV_LINE
    for k in json.loads((kit / "ko/index.json").read_text(encoding="utf-8-sig")):
        yield "ko_synth", k["file"], kit / "ko" / k["file"], {"text": k["text"]}, DEV_WORDS, DEV_LINE
    if heldout:
        for r in map(json.loads, heldout.read_text(encoding="utf-8").splitlines()):
            yield "ko_heldout", r["id"], heldout.parent / r["audio"], {"text": r["text"]}, DEV_WORDS, DEV_LINE


def summary(rows, v):
    def of(kind): return [r for r in rows if r["kind"] == kind]
    out = {}
    for kind in ("english", "mixed"):
        rs = of(kind)
        out[kind] = {"count": len(rs), "wer": round(100 * sum(r[v + "_err"] for r in rs) / max(1, sum(r["n"] for r in rs)), 2),
                     "hangul": sum(bool(HANGUL.search(r[v])) for r in rs), "empty": sum(not r[v] for r in rs),
                     "ko_lost": sum(r[v + "_lost"] for r in rs)}
    ko = of("user_ko")
    out["user_ko"] = {"count": len(ko), "korean": sum(hangul_ratio(r[v]) >= 0.5 for r in ko), "empty": sum(not r[v] for r in ko)}
    oth = of("user_other")
    out["user_other"] = {"count": len(oth), "hangul": sum(bool(HANGUL.search(r[v])) for r in oth), "empty": sum(not r[v] for r in oth)}
    syn = of("ko_synth")
    out["ko_synth"] = {"count": len(syn), "korean": sum(hangul_ratio(r[v]) >= 0.5 for r in syn)}
    held = of("ko_heldout")
    if held:
        e = sum(r[v + "_cer"][0] for r in held); n = sum(r[v + "_cer"][1] for r in held)
        out["ko_heldout"] = {"count": len(held), "korean": sum(hangul_ratio(r[v]) >= 0.5 for r in held), "cer": round(100 * e / max(n, 1), 2)}
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--kit", type=Path, required=True)
    ap.add_argument("--model", required=True, help="CTranslate2 모델 폴더")
    ap.add_argument("--name", required=True)
    ap.add_argument("--heldout", type=Path, default=Path.home() / "data/aihub/71260/sample/manifest.heldout.jsonl")
    ap.add_argument("--variants", nargs="+", default=["old", "new"], help="old = 지금 워커 프롬프트, new = -787 끝말 붙인 판")
    a = ap.parse_args()

    from faster_whisper import WhisperModel
    sys.path.insert(0, str(a.kit))
    from analyze_scripts import assess
    mods = {v: load_module(a.kit / f"stt_{v}.py") for v in a.variants}
    model = WhisperModel(a.model, device="cuda", compute_type="float16")
    rows = []
    for kind, name, path, ref, words, line in items(a.kit, a.heldout if a.heldout.exists() else None):
        audio, row = load_audio(path), {"kind": kind, "name": name}
        for v, m in mods.items():
            segs, _ = model.transcribe(audio, language="ko", beam_size=5, temperature=0, condition_on_previous_text=False,
                                       initial_prompt=m.stt_prompt(words, line))
            raw = " ".join(s.text.strip() for s in segs).strip()
            row[v] = "" if m.is_prompt_echo(raw, words, line) else raw
            row[v + "_raw"] = raw
            if kind in ("english", "mixed"):
                s = assess(ref["text"], row[v], ref.get("accept", []))
                row[v + "_err"], row["n"] = s["normalized_word_errors"], s["normalized_reference_words"]
                row[v + "_lost"] = "korean_script_not_retained" in s["flags"]
            if kind == "ko_heldout":
                row[v + "_cer"] = cer(ref["text"], row[v])
        rows.append(row)
    out = a.kit / "results"; out.mkdir(exist_ok=True)
    (out / f"{a.name}.private.jsonl").write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
    result = {"name": a.name, "model": a.model, **{v: summary(rows, v) for v in a.variants}}
    (out / f"{a.name}.summary.json").write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
