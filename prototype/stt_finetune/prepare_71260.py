"""AI Hub 71260(한영 혼합 인식) 샘플 → 한국어 발화 구간 wav + 목록(jsonl). 영어 STT LoRA에 한국어를 섞기 위한 것.

  python prepare_71260.py                       # ~/Downloads/sample.zip → ~/data/aihub/71260/sample
  python prepare_71260.py --zip <zip> --out <폴더> --heldout 2

zip 안에는 2인 대화마다 JSON(발화별 text·startTime·endTime)과 16kHz 16비트 모노 pcm이 있다.
- 대화 몇 개(--heldout, 화자가 겹치지 않음)는 한국어 확인용 목록으로 떼어 둔다.
- 외래어를 한글로 적는 데이터라, 게임 메뉴와 겹치는 외래어가 든 발화는 학습에서 뺀다.
  한국식 발음 영어 메뉴(Iced Americano)를 한글로 끌어당기지 않게 하려는 것 (S15P31A305-397).
- 71418 전사 형식(구두점 없음)에 맞춰 . ? , 를 지운다.
AI Hub 데이터라 결과는 리포 밖에 두고 외부 API로 보내지 않는다.
"""
import argparse, json, re, wave, zipfile
from pathlib import Path

SR = 16000
PAD = 0.1   # 발화 시각 앞뒤 여유(초)
MENU_LOANWORDS = re.compile("아메리카노|라떼|라테|아이스|커피|머핀|에스프레소|카푸치노|베이글|크루아상|주스|밀크|오트|소이|티")
PUNCT = re.compile(r"[.?,!]")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--zip", type=Path, default=Path.home() / "Downloads" / "sample.zip")
    ap.add_argument("--out", type=Path, default=Path.home() / "data" / "aihub" / "71260" / "sample")
    ap.add_argument("--heldout", type=int, default=2, help="확인용으로 떼어 둘 대화 수 (파일 이름 순서 끝에서)")
    ap.add_argument("--min-sec", type=float, default=1.0)
    ap.add_argument("--max-sec", type=float, default=29.0)
    a = ap.parse_args()

    z = zipfile.ZipFile(a.zip)
    by_stem = {}
    for n in z.namelist():
        if n.endswith((".json", ".pcm")):
            by_stem.setdefault(Path(n).stem, {})[Path(n).suffix] = n
    convs = sorted(s for s, f in by_stem.items() if ".json" in f and ".pcm" in f)
    heldout = set(convs[-a.heldout:]) if a.heldout else set()
    (a.out / "wav").mkdir(parents=True, exist_ok=True)

    rows = {"train": [], "heldout": []}
    dropped = {"no_text": 0, "menu_loanword": 0, "length": 0}
    for conv in convs:
        meta = json.loads(z.read(by_stem[conv][".json"]).decode("utf-8"))
        pcm = z.read(by_stem[conv][".pcm"])
        total = len(pcm) // 2 / SR
        for i, d in enumerate(meta["dialogs"]):
            text = d.get("text", "").strip()
            if not text:
                dropped["no_text"] += 1; continue
            start, end = max(0.0, float(d["startTime"]) - PAD), min(total, float(d["endTime"]) + PAD)
            if not a.min_sec <= end - start <= a.max_sec:
                dropped["length"] += 1; continue
            split = "heldout" if conv in heldout else "train"
            if split == "train" and MENU_LOANWORDS.search(text):
                dropped["menu_loanword"] += 1; continue
            name = f"{conv}_{i:03d}"
            with wave.open(str(a.out / "wav" / f"{name}.wav"), "wb") as w:
                w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
                w.writeframes(pcm[int(start * SR) * 2:int(end * SR) * 2])
            rows[split].append({"id": name, "audio": f"wav/{name}.wav", "text": " ".join(PUNCT.sub("", text).split()),
                                "duration": round(end - start, 2), "speaker": d["speaker_id"], "conversation": conv, "language": "ko"})

    for split, rs in rows.items():
        (a.out / f"manifest.{split}.jsonl").write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rs), encoding="utf-8")
        speakers = {r["speaker"] for r in rs}
        print(f"{split}: 대화 {len({r['conversation'] for r in rs})} 화자 {len(speakers)} 구간 {len(rs)} "
              f"{sum(r['duration'] for r in rs) / 3600:.2f}h")
    print("뺀 것", dropped)


if __name__ == "__main__":
    main()
