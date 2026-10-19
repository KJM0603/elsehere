"""학습 구간 거르기: 구간마다 whisper-small로 받아써 라벨이 음성과 안 맞는 구간을 뺀다. (.venv에서 실행)

  .venv/Scripts/python filter_segments.py --split training

빼는 것:
  짝 오류 파일  원본 파일의 구간 WER 중앙값이 --file-wer 이상 (음성이 다른 질문의 답, check_pairs.py와 같은 문제)
  라벨 누락    인식 단어 수 / 정답 단어 수가 --max-ratio 이상 (음성에 있는 말이 라벨에서 빠짐, 예: 0354_07)
  완전 불일치  구간 WER이 --seg-wer 이상
학습자 말을 Whisper가 고쳐 받아쓰는 것(반복 삭제 등)은 단어 수를 줄이는 쪽이라 비율 하한은 두지 않는다.
WER 기준도 넉넉히 둬서, 알아듣기 어려운 초급 발화(미세조정으로 고치려는 바로 그 말)는 되도록 남긴다.
결과: <split>/seg_check.jsonl(구간별), <split>/manifest.clean.jsonl
"""
import argparse, json, statistics, time
from collections import defaultdict

import torch

from eval_local import DATA, load_wav, wer, words


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--split", default="training")
    ap.add_argument("--model", default="openai/whisper-small")
    ap.add_argument("--batch", type=int, default=32)
    ap.add_argument("--seg-wer", type=float, default=0.8)
    ap.add_argument("--file-wer", type=float, default=0.7)
    ap.add_argument("--max-ratio", type=float, default=1.5)
    a = ap.parse_args()

    from transformers import WhisperForConditionalGeneration, WhisperProcessor
    proc = WhisperProcessor.from_pretrained(a.model)
    model = WhisperForConditionalGeneration.from_pretrained(a.model, torch_dtype=torch.float16).cuda().eval()
    split_dir = DATA / a.split
    rows = [json.loads(l) for l in (split_dir / "manifest.jsonl").read_text(encoding="utf-8").splitlines()]
    t0, checked = time.time(), []
    for i in range(0, len(rows), a.batch):
        batch = rows[i:i + a.batch]
        feats = proc.feature_extractor([load_wav(split_dir / r["audio"]) for r in batch], sampling_rate=16000,
                                       return_tensors="pt").input_features.to("cuda", torch.float16)
        with torch.inference_mode():
            ids = model.generate(feats, language="en", task="transcribe", max_new_tokens=220)
        for r, hyp in zip(batch, proc.batch_decode(ids, skip_special_tokens=True)):
            rw = len(words(r["text"]))
            checked.append({"id": r["id"], "source": r["source"], "level": r["level"], "wer": round(wer(r["text"], hyp), 3),
                            "ratio": round(len(words(hyp)) / max(rw, 1), 3), "ref_words": rw, "hyp": hyp.strip()})
        if (i // a.batch) % 50 == 0:
            done = i + len(batch)
            print(f"  {done}/{len(rows)} 구간, {time.time() - t0:.0f}초 (남은 시간 약 {(time.time() - t0) / done * (len(rows) - done) / 60:.0f}분)", flush=True)

    by_src = defaultdict(list)
    for c in checked: by_src[c["source"]].append(c["wer"])
    bad_files = {s for s, ws in by_src.items() if statistics.median(ws) >= a.file_wer}
    reason = {}
    for c in checked:
        c["drop"] = ("file_mismatch" if c["source"] in bad_files else
                     "label_missing" if c["ref_words"] >= 3 and c["ratio"] >= a.max_ratio else
                     "seg_mismatch" if c["wer"] >= a.seg_wer else None)
        reason[c["id"]] = c["drop"]
    with open(split_dir / "seg_check.jsonl", "w", encoding="utf-8") as f:
        for c in checked: f.write(json.dumps(c, ensure_ascii=False) + "\n")
    kept = [r for r in rows if not reason.get(r["id"])]
    with open(split_dir / "manifest.clean.jsonl", "w", encoding="utf-8") as f:
        for r in kept: f.write(json.dumps(r, ensure_ascii=False) + "\n")

    drops = defaultdict(lambda: [0, 0.0])
    dur = {r["id"]: r["duration"] for r in rows}
    for k, v in reason.items():
        if v: drops[v][0] += 1; drops[v][1] += dur[k] / 3600
    lv = defaultdict(float)
    for r in kept: lv[r["level"]] += r["duration"] / 3600
    print(json.dumps({"segments": len(rows), "kept": len(kept), "hours_kept": round(sum(lv.values()), 2),
                      "hours_by_level": {k: round(v, 2) for k, v in lv.items()}, "bad_files": len(bad_files),
                      "dropped": {k: {"count": c, "hours": round(h, 2)} for k, (c, h) in drops.items()},
                      "median_wer_small": round(statistics.median(c["wer"] for c in checked), 3),
                      "elapsed_s": round(time.time() - t0)}, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
