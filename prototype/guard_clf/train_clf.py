"""KcELECTRA 무례 판정기 학습 (2026-10-19, v1: 공개 데이터만).

    prototype/stt_finetune/.venv/Scripts/python.exe prototype/guard_clf/train_clf.py --name v1-public
    prototype/stt_finetune/.venv/Scripts/python.exe prototype/guard_clf/train_clf.py --name v1-public --eval-only --final-test

학습: BEEP!(apeach/beep.train.csv, 1=Spoiled) + K-MHaS train(라벨 8=해당사항없음 → 0, 나머지 → 1). 뉴스 댓글이라 게임 대화와 분포가 다르다.
고르기: 개발셋(eval/dev_v1_1.jsonl, 라벨 가이드 v1)으로 체크포인트와 판정 기준값(threshold)을 고른다. 보조로 APEACH 평가셋.
잠긴 테스트셋은 --final-test일 때만, 고른 체크포인트·기준값 그대로 한 번 잰다 (eval/runs.jsonl에 기록, 틀린 문장은 찍지 않음).
입력은 학습자 문장만 (v1). 앞 NPC 대사를 함께 넣는 맥락 모델은 다음 판에서.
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
DEV = HERE / "eval/dev_v1_1.jsonl"   # 라벨 가이드 v1 반영 (apply_guide.py)
TEST = HERE / "eval/test_locked_v1_1.jsonl"   # 라벨 가이드 v1.1로 다시 맞춘 판 (relabel_test.py)
RUN_LOG = HERE / "eval/runs.jsonl"


def load_public() -> list[tuple[str, int]]:
    rows = []
    with open(DATA / "apeach/beep.train.csv", encoding="utf-8") as f:
        rows += [(r["text"], int(r["class"])) for r in csv.DictReader(f)]
    for line in (DATA / "kmhas/kmhas_train.txt").read_text(encoding="utf-8").splitlines()[1:]:
        text, label = line.rsplit("\t", 1)
        rows.append((text.strip().strip('"'), 0 if label.strip() == "8" else 1))
    return [(t, y) for t, y in rows if t]


def load_jsonl(path: Path) -> list[tuple[str, int]]:
    items = [json.loads(l) for l in path.read_text(encoding="utf-8").splitlines() if l.strip()]
    return [(x["text"], x["rude"]) for x in items if x.get("sure", True) and x["rude"] in (0, 1)]


def load_apeach() -> list[tuple[str, int]]:
    with open(DATA / "apeach/apeach.test.csv", encoding="utf-8") as f:
        return [(r["text"], int(r["class"])) for r in csv.DictReader(f)]


@torch.no_grad()
def predict(model, tok, texts: list[str], device: str, bs: int = 64) -> list[float]:
    model.eval()
    probs = []
    for i in range(0, len(texts), bs):
        enc = tok(texts[i:i + bs], truncation=True, max_length=128, padding=True, return_tensors="pt").to(device)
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


def cpu_latency(model, tok, texts: list[str]) -> dict:
    """AI 워커는 CPU에서 돌 수 있으니 한 문장씩 CPU 지연을 잰다."""
    m = model.to("cpu").float().eval()
    torch.set_num_threads(4)
    lat = []
    with torch.no_grad():
        for t in texts[:50]:
            s = time.perf_counter()
            m(**tok(t, truncation=True, max_length=128, return_tensors="pt"))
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
    dev_x, dev_y = [t for t, _ in dev], [y for _, y in dev]
    log = {"name": a.name, "args": vars(a), "started": datetime.now().isoformat(timespec="seconds"), "evals": []}

    if not a.eval_only:
        train = load_public()
        random.shuffle(train)
        print(f"학습 {len(train)}문장 (무례 {sum(y for _, y in train)}), 개발 {len(dev)}문장, {device}")
        model = ElectraForSequenceClassification.from_pretrained(BASE, num_labels=2).to(device)
        loader = DataLoader(train, batch_size=a.bs, shuffle=True, collate_fn=lambda b: (
            tok([t for t, _ in b], truncation=True, max_length=128, padding=True, return_tensors="pt"), torch.tensor([y for _, y in b])))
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
                    s = best_threshold(dev_y, predict(model, tok, dev_x, device))
                    log["evals"].append({"step": step, **s})
                    print(f"\n  [{step}] 개발셋 F1 {s['f1']:.3f} (기준값 {s['threshold']}, 정밀도 {s['precision']:.1%}, 재현율 {s['recall']:.1%})")
                    if s["f1"] > best:
                        best = s["f1"]
                        model.save_pretrained(best_dir)
                        tok.save_pretrained(best_dir)
                        (best_dir / "threshold.json").write_text(json.dumps({"threshold": s["threshold"], "step": step, "dev": s}), encoding="utf-8")
                if step >= total:
                    break
        log["train_minutes"] = round((time.time() - t0) / 60, 1)

    # 고른 체크포인트로 평가
    chosen = json.loads((best_dir / "threshold.json").read_text(encoding="utf-8"))
    th = chosen["threshold"]
    model = ElectraForSequenceClassification.from_pretrained(best_dir).to(device)
    dev_probs = predict(model, tok, dev_x, device)
    log["chosen"] = {"step": chosen["step"], "threshold": th, "dev": scores(dev_y, dev_probs, th)}
    ap_rows = load_apeach()
    log["apeach"] = scores([y for _, y in ap_rows], predict(model, tok, [t for t, _ in ap_rows], device), th)
    d = log["chosen"]["dev"]
    print(f"고른 체크포인트: 스텝 {chosen['step']}, 기준값 {th}")
    print(f"  개발셋 F1 {d['f1']:.3f} · 정밀도 {d['precision']:.1%} · 재현율 {d['recall']:.1%} (TP {d['tp']} FP {d['fp']} FN {d['fn']} TN {d['tn']})")
    print(f"  APEACH(보조) F1 {log['apeach']['f1']:.3f} · 정확도 {log['apeach']['accuracy']:.1%}")
    if a.final_test:
        test = load_jsonl(TEST)
        s = scores([y for _, y in test], predict(model, tok, [t for t, _ in test], device), th)
        log["test"] = s
        print(f"  잠긴 테스트셋 F1 {s['f1']:.3f} · 정밀도 {s['precision']:.1%} · 재현율 {s['recall']:.1%} · 정확도 {s['accuracy']:.1%} "
              f"(TP {s['tp']} FP {s['fp']} FN {s['fn']} TN {s['tn']})")
        with RUN_LOG.open("a", encoding="utf-8") as f:
            f.write(json.dumps({"t": datetime.now().isoformat(timespec="seconds"), "what": f"clf:{a.name}", "step": chosen["step"], **s}, ensure_ascii=False) + "\n")
    log["latency"] = cpu_latency(model, tok, dev_x)
    print(f"  CPU 한 문장 지연 중앙 {log['latency']['cpu_median_ms']}ms (p90 {log['latency']['cpu_p90_ms']}ms)")
    RESULTS.mkdir(exist_ok=True)
    (RESULTS / f"clf-{a.name}{'-eval' if a.eval_only else ''}.json").write_text(json.dumps(log, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
