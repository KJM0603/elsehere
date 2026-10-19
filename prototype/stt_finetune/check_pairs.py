"""음성과 라벨이 서로 다른 답인 원본 파일(짝 오류)을 골라낸다.

  python check_pairs.py --split validation

AI Hub 71418에는 음성은 다른 질문의 답인데 전사는 원래 질문의 답인 파일이 섞여 있다
(예: ESPEAK_2633_TM_PREP_F_GS_13 — 전사는 집값 이야기, 음성은 파스타 주문 항의).
원본 파일마다 가장 긴 구간 하나를 whisper-small로 받아써 WER이 --bad 이상이면 짝 오류로 본다.
학습자 영어라 멀쩡한 구간도 WER이 0.3~0.5까지 나오니 기준은 넉넉하게 잡는다.
결과: <split>/pair_check.jsonl(파일별 WER), <split>/manifest.clean.jsonl(짝 오류 파일의 구간을 뺀 목록)
"""
import argparse, json, time
from collections import defaultdict
from pathlib import Path

from eval_local import DATA, load_wav, wer


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--split", default="validation")
    ap.add_argument("--model", default="small")
    ap.add_argument("--bad", type=float, default=0.8, help="이 WER 이상이면 짝 오류")
    ap.add_argument("--min-words", type=int, default=8, help="정답 단어가 이보다 적은 구간은 판정에 안 씀")
    a = ap.parse_args()

    from faster_whisper import WhisperModel
    split_dir = DATA / a.split
    rows = [json.loads(l) for l in (split_dir / "manifest.jsonl").read_text(encoding="utf-8").splitlines()]
    by_src = defaultdict(list)
    for r in rows: by_src[r["source"]].append(r)
    model = WhisperModel(a.model, device="cuda", compute_type="float16")
    out, t0 = open(split_dir / "pair_check.jsonl", "w", encoding="utf-8"), time.time()
    bad = set()
    for n, (src, segs) in enumerate(sorted(by_src.items()), 1):
        cand = [s for s in segs if len(s["text"].split()) >= a.min_words] or segs
        s = max(cand, key=lambda s: s["duration"])
        hyp = " ".join(x.text.strip() for x in model.transcribe(load_wav(split_dir / s["audio"]), language="en", beam_size=1,
                                                                   condition_on_previous_text=False)[0])
        w = wer(s["text"], hyp)
        if w >= a.bad: bad.add(src)
        out.write(json.dumps({"source": src, "segment": s["id"], "level": s["level"], "wer": round(w, 3), "bad": w >= a.bad,
                              "ref": s["text"], "hyp": hyp}, ensure_ascii=False) + "\n")
        if n % 250 == 0:
            print(f"  {n}/{len(by_src)} 파일, 짝 오류 {len(bad)}개, {time.time() - t0:.0f}초", flush=True)
    out.close()
    with open(split_dir / "manifest.clean.jsonl", "w", encoding="utf-8") as f:
        for r in rows:
            if r["source"] not in bad: f.write(json.dumps(r, ensure_ascii=False) + "\n")
    kept = [r for r in rows if r["source"] not in bad]
    print(json.dumps({"files": len(by_src), "bad_files": len(bad), "bad_share": round(len(bad) / len(by_src), 4),
                      "segments_kept": len(kept), "hours_kept": round(sum(r["duration"] for r in kept) / 3600, 2),
                      "elapsed_s": round(time.time() - t0)}, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
