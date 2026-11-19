"""KcELECTRA 무례 판정기 학습 (2026-10-19).

    prototype/stt_finetune/.venv/Scripts/python.exe prototype/guard_clf/train_clf.py --name v1-public
    prototype/stt_finetune/.venv/Scripts/python.exe prototype/guard_clf/train_clf.py --name v2-mix --synth prototype/guard_clf/synth/train_v1.jsonl
    prototype/stt_finetune/.venv/Scripts/python.exe prototype/guard_clf/train_clf.py --name v2-mix --eval-only --final-test

학습 데이터
  - 공개(기본 포함, --no-public으로 뺌): BEEP!(apeach/beep.train.csv, 1=Spoiled) + K-MHaS train(라벨 8=해당사항없음 → 0, 나머지 → 1). 뉴스 댓글.
  - 합성(--synth): Claude 교사가 라벨 가이드 v1.1로 단 게임 대화형 문장 (build_synth.py). --synth-repeat로 여러 번 넣어 비중을 올린다.
입력: 기본은 학습자 문장만. --context면 (학습자 문장, 앞 NPC 대사)를 문장 쌍으로 넣는다 (공개 데이터는 앞 대사가 빈 문자열).
고르기: 개발셋(eval/dev_v1_1.jsonl, 라벨 가이드 v1.1)으로 체크포인트와 판정 기준값(threshold)을 고른다. 보조로 APEACH 평가셋.
잠긴 테스트셋은 --final-test일 때만, 고른 체크포인트·기준값 그대로 한 번 잰다 (eval/runs.jsonl에 기록, 틀린 문장은 찍지 않음).
체크포인트는 저장소 밖 ~/data/guard_clf/runs/<name>/, 점수는 prototype/guard_clf/results/clf-<name>.json.
"""
import argparse
import csv
import json
import random
import statistics
import time
from datetime import datetime
from pathlib import Path

import torch
from torch.utils.data import DataLoader
from transformers import AutoTokenizer, ElectraForSequenceClassification, get_linear_schedule_with_warmup

HERE = Path(__file__).resolve().parent
DATA = Path.home() / "data/guard_clf"
BASE = DATA / "kcelectra"
RUNS_DIR = DATA / "runs"
RESULTS = HERE / "results"
DEV = HERE / "eval/dev_v1_1.jsonl"   # 라벨 가이드 v1.1 반영 (apply_guide.py)
TEST = HERE / "eval/test_locked_v1_1.jsonl"   # 라벨 가이드 v1.1로 다시 맞춘 판 (relabel_test.py)
RUN_LOG = HERE / "eval/runs.jsonl"


def item(text: str, y: int, prev: str = "") -> dict:
    return {"text": text, "prev": prev or "", "y": y}


def load_public() -> list[dict]:
    rows = []
    with open(DATA / "apeach/beep.train.csv", encoding="utf-8") as f:
        rows += [item(r["text"], int(r["class"])) for r in csv.DictReader(f)]
    for line in (DATA / "kmhas/kmhas_train.txt").read_text(encoding="utf-8").splitlines()[1:]:
        text, label = line.rsplit("\t", 1)
        rows.append(item(text.strip().strip('"'), 0 if label.strip() == "8" else 1))
    return [r for r in rows if r["text"]]


def load_jsonl(path: Path) -> list[dict]:
    rows = [json.loads(l) for l in path.read_text(encoding="utf-8").splitlines() if l.strip()]
    return [item(x["text"], x["rude"], x.get("prev", "")) for x in rows if x.get("sure", True) and x["rude"] in (0, 1)]


def load_apeach() -> list[dict]:
    with open(DATA / "apeach/apeach.test.csv", encoding="utf-8") as f:
        return [item(r["text"], int(r["class"])) for r in csv.DictReader(f)]


def encode(tok, batch: list[dict], context: bool):
    texts = [b["text"] for b in batch]
    if context:   # (학습자 문장, 앞 NPC 대사): 길면 긴 쪽부터 자른다 (only_second는 앞 대사가 빈 긴 공개 데이터 문장에서 실패)
        return tok(texts, [b["prev"] for b in batch], truncation="longest_first", max_length=128, padding=True, return_tensors="pt")
    return tok(texts, truncation=True, max_length=128, padding=True, return_tensors="pt")


@torch.no_grad()
def predict(model, tok, rows: list[dict], device: str, context: bool, bs: int = 64) -> list[float]:
    model.eval()
    probs = []
    for i in range(0, len(rows), bs):
        enc = encode(tok, rows[i:i + bs], context).to(device)
        with torch.autocast(device, dtype=torch.bfloat16, enabled=device == "cuda"):
            logits = model(**enc).logits.float()
        probs += torch.softmax(logits, -1)[:, 1].tolist()
    return probs


def scores(labels: list[int], probs: list[float], th: float) -> dict:
    tp = sum(1 for y, p in zip(labels, probs) if y and p >= th)
    fp = sum(1 for y, p in zip(labels, probs) if not y and p >= th)
    fn = sum(1 for y, p in zip(labels, probs) if y and p < th)
    tn = len(labels) - tp - fp - fn
    pr = tp / (tp + fp) if tp + fp else 0.0
    rc = tp / (tp + fn) if tp + fn else 0.0
    return {"n": len(labels), "tp": tp, "fp": fp, "fn": fn, "tn": tn, "accuracy": round((tp + tn) / len(labels), 4),
            "precision": round(pr, 4), "recall": round(rc, 4), "f1": round(2 * pr * rc / (pr + rc), 4) if pr + rc else 0.0, "threshold": th}


def best_threshold(labels: list[int], probs: list[float]) -> dict:
    """개발셋에서 F1이 가장 높은 기준값 (0.05~0.95)."""
    return max((scores(labels, probs, th / 100) for th in range(5, 96, 5)), key=lambda s: (s["f1"], -abs(s["threshold"] - 0.5)))


def cpu_latency(model, tok, rows: list[dict], context: bool) -> dict:
    """AI 워커는 CPU에서 돌 수 있으니 한 문장씩 CPU 지연을 잰다."""
    m = model.to("cpu").float().eval()
    torch.set_num_threads(4)
    lat = []
    with torch.no_grad():
        for r in rows[:50]:
            s = time.perf_counter()
            m(**encode(tok, [r], context))
            lat.append(time.perf_counter() - s)
    return {"cpu_median_ms": round(statistics.median(lat) * 1000, 1), "cpu_p90_ms": round(sorted(lat)[int(len(lat) * 0.9) - 1] * 1000, 1)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--name", required=True)
    ap.add_argument("--epochs", type=float, default=1.0)
    ap.add_argument("--bs", type=int, default=32)
    ap.add_argument("--lr", type=float, default=3e-5)
    ap.add_argument("--eval-every", type=int, default=400)
    ap.add_argument("--max-steps", type=int, default=0, help="시험용: 이 스텝에서 멈춤")
    ap.add_argument("--synth", nargs="*", default=[], help="합성 학습 데이터 jsonl (text, prev, rude)")
    ap.add_argument("--synth-repeat", type=int, default=1, help="합성 데이터를 몇 번 넣을지 (공개 데이터 8.7만 대비 비중 올리기)")
    ap.add_argument("--no-public", action="store_true", help="공개 데이터(BEEP+K-MHaS)를 빼고 합성만")
    ap.add_argument("--context", action="store_true", help="앞 NPC 대사를 문장 쌍으로 함께 넣음")
    ap.add_argument("--eval-only", action="store_true", help="학습 없이 저장된 최선 체크포인트로 평가")
    ap.add_argument("--final-test", action="store_true", help="잠긴 테스트셋을 한 번 잰다 (모델·기준값을 다 고른 뒤에만)")
    ap.add_argument("--seed", type=int, default=0)
    a = ap.parse_args()

    random.seed(a.seed)
    torch.manual_seed(a.seed)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    out_dir = RUNS_DIR / a.name
    best_dir = out_dir / "best"
    tok = AutoTokenizer.from_pretrained(BASE)
    dev = load_jsonl(DEV)
    dev_y = [r["y"] for r in dev]
    log = {"name": a.name, "args": vars(a), "started": datetime.now().isoformat(timespec="seconds"), "evals": []}

    if not a.eval_only:
        public = [] if a.no_public else load_public()
        synth = [r for f in a.synth for r in load_jsonl(Path(f))]
        train = public + synth * a.synth_repeat
        random.shuffle(train)
        log["data"] = {"public": len(public), "synth": len(synth), "synth_repeat": a.synth_repeat, "total": len(train)}
        print(f"학습 {len(train)}문장 (공개 {len(public)} + 합성 {len(synth)}×{a.synth_repeat}, 무례 {sum(r['y'] for r in train)}), "
              f"개발 {len(dev)}문장, 맥락 {'포함' if a.context else '없음'}, {device}")
        model = ElectraForSequenceClassification.from_pretrained(BASE, num_labels=2).to(device)
        loader = DataLoader(train, batch_size=a.bs, shuffle=True, collate_fn=lambda b: (encode(tok, b, a.context), torch.tensor([r["y"] for r in b])))
        total = a.max_steps or int(len(loader) * a.epochs)
        opt = torch.optim.AdamW(model.parameters(), lr=a.lr, weight_decay=0.01)
        sched = get_linear_schedule_with_warmup(opt, int(total * 0.06), total)
        step, best, t0 = 0, -1.0, time.time()
        while step < total:
            for enc, y in loader:
                model.train()
                with torch.autocast(device, dtype=torch.bfloat16, enabled=device == "cuda"):
                    loss = model(**enc.to(device), labels=y.to(device)).loss
                loss.backward()
                torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
                opt.step(); sched.step(); opt.zero_grad()
                step += 1
                if step % 50 == 0:
                    print(f"\r  스텝 {step}/{total} 손실 {loss.item():.3f} ({(time.time() - t0) / step:.2f}s/스텝)", end="", flush=True)
                if step % a.eval_every == 0 or step == total:
                    s = best_threshold(dev_y, predict(model, tok, dev, device, a.context))
                    log["evals"].append({"step": step, **s})
                    print(f"\n  [{step}] 개발셋 F1 {s['f1']:.3f} (기준값 {s['threshold']}, 정밀도 {s['precision']:.1%}, 재현율 {s['recall']:.1%})")
                    if s["f1"] > best:
                        best = s["f1"]
                        model.save_pretrained(best_dir)
                        tok.save_pretrained(best_dir)
                        (best_dir / "threshold.json").write_text(json.dumps({"threshold": s["threshold"], "step": step, "context": a.context, "dev": s}),
                                                                 encoding="utf-8")
                if step >= total:
                    break
        log["train_minutes"] = round((time.time() - t0) / 60, 1)

    # 고른 체크포인트로 평가 (맥락 여부는 학습 때 저장한 값을 따른다)
    chosen = json.loads((best_dir / "threshold.json").read_text(encoding="utf-8"))
    th, context = chosen["threshold"], chosen.get("context", False)
    model = ElectraForSequenceClassification.from_pretrained(best_dir).to(device)
    log["chosen"] = {"step": chosen["step"], "threshold": th, "context": context, "dev": scores(dev_y, predict(model, tok, dev, device, context), th)}
    ap_rows = load_apeach()
    log["apeach"] = scores([r["y"] for r in ap_rows], predict(model, tok, ap_rows, device, context), th)
    d = log["chosen"]["dev"]
    print(f"고른 체크포인트: 스텝 {chosen['step']}, 기준값 {th}, 맥락 {'포함' if context else '없음'}")
    print(f"  개발셋 F1 {d['f1']:.3f} · 정밀도 {d['precision']:.1%} · 재현율 {d['recall']:.1%} (TP {d['tp']} FP {d['fp']} FN {d['fn']} TN {d['tn']})")
    print(f"  APEACH(보조) F1 {log['apeach']['f1']:.3f} · 정확도 {log['apeach']['accuracy']:.1%}")
    if a.final_test:
        test = load_jsonl(TEST)
        s = scores([r["y"] for r in test], predict(model, tok, test, device, context), th)
        log["test"] = s
        print(f"  잠긴 테스트셋 F1 {s['f1']:.3f} · 정밀도 {s['precision']:.1%} · 재현율 {s['recall']:.1%} · 정확도 {s['accuracy']:.1%} "
              f"(TP {s['tp']} FP {s['fp']} FN {s['fn']} TN {s['tn']})")
        with RUN_LOG.open("a", encoding="utf-8") as f:
            f.write(json.dumps({"t": datetime.now().isoformat(timespec="seconds"), "what": f"clf:{a.name}", "testset": TEST.stem,
                                "step": chosen["step"], **s}, ensure_ascii=False) + "\n")
    log["latency"] = cpu_latency(model, tok, dev, context)
    print(f"  CPU 한 문장 지연 중앙 {log['latency']['cpu_median_ms']}ms (p90 {log['latency']['cpu_p90_ms']}ms)")
    RESULTS.mkdir(exist_ok=True)
    (RESULTS / f"clf-{a.name}{'-eval' if a.eval_only else ''}.json").write_text(json.dumps(log, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
