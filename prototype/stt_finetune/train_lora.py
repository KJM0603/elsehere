"""whisper-small LoRA 미세조정 (노트북 6GB 가능성 확인용). .venv에서 실행.

  .venv/Scripts/python train_lora.py --epochs 2
  .venv/Scripts/python train_lora.py --max-steps 50 --eval-every 25     # 돌아가는지만 확인

학습: ~/data/aihub/71418/training/manifest.clean.jsonl (filter_segments.py 결과)
중간 평가: 검증셋 manifest.clean.jsonl에서 수준별로 뽑은 구간을 greedy로 받아써 WER (eval_local.py와 같은 정규화)
끝나면 LoRA를 합쳐 checkpoints/<이름>/ct2 로 바꿔 둔다 → eval_local.py --model checkpoints/<이름>/ct2 로 기준선과 같은 방식으로 비교.
전사는 AI Hub 그대로(소문자·구두점 없음·uh/um·말 반복 유지)를 배운다 — 학습자가 실제로 한 말을 받아쓰게 하려는 것.
"""
import argparse, functools, json, math, random, time
from datetime import datetime
from pathlib import Path

import numpy as np
import torch
from torch.utils.data import DataLoader, Dataset

from eval_local import DATA, LEVELS, load_wav, wer, words

HERE = Path(__file__).resolve().parent


class Segments(Dataset):
    def __init__(self, rows, split_dir, proc, max_label=440):
        self.rows, self.dir, self.proc, self.max_label = rows, split_dir, proc, max_label

    def __len__(self):
        return len(self.rows)

    def __getitem__(self, i):
        r = self.rows[i]
        feats = self.proc.feature_extractor(load_wav(self.dir / r["audio"]), sampling_rate=16000).input_features[0]
        labels = self.proc.tokenizer(r["text"]).input_ids[:self.max_label]   # <|startoftranscript|><|en|><|transcribe|><|notimestamps|> … <|endoftext|>
        return {"input_features": feats, "labels": labels}


def collate(batch, start_id):
    feats = torch.from_numpy(np.stack([b["input_features"] for b in batch]))
    n = max(len(b["labels"]) for b in batch)
    labels = torch.full((len(batch), n), -100, dtype=torch.long)
    for i, b in enumerate(batch):
        labels[i, :len(b["labels"])] = torch.tensor(b["labels"])
    if (labels[:, 0] == start_id).all():   # 모델이 decoder_start를 스스로 앞에 붙이므로 라벨에서는 뺀다
        labels = labels[:, 1:]
    return {"input_features": feats, "labels": labels}


def eval_rows(per_level, seed):
    rows = [json.loads(l) for l in (DATA / "validation" / "manifest.clean.jsonl").read_text(encoding="utf-8").splitlines()]
    rng, out = random.Random(seed), []
    for lv in LEVELS:
        g = [r for r in rows if r["level"] == lv]
        out += rng.sample(g, min(per_level, len(g)))
    return out


@torch.inference_mode()
def evaluate(model, proc, rows, batch=16):
    model.eval()
    errs = ref_n = 0
    by = {}
    for i in range(0, len(rows), batch):
        b = rows[i:i + batch]
        feats = proc.feature_extractor([load_wav(DATA / "validation" / r["audio"]) for r in b], sampling_rate=16000,
                                       return_tensors="pt").input_features.to("cuda")
        with torch.autocast("cuda", dtype=torch.bfloat16):
            ids = model.generate(input_features=feats, language="en", task="transcribe", max_new_tokens=220)
        for r, hyp in zip(b, proc.batch_decode(ids, skip_special_tokens=True)):
            n = len(words(r["text"])); e = wer(r["text"], hyp) * n
            errs += e; ref_n += n
            s = by.setdefault(r["level"], [0.0, 0]); s[0] += e; s[1] += n
    model.train()
    return round(errs / max(ref_n, 1), 4), {lv: round(e / max(n, 1), 4) for lv, (e, n) in by.items()}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--base", default="openai/whisper-small")
    ap.add_argument("--name", default=None, help="checkpoints/ 아래 폴더 이름 (기본: small-lora-<시각>)")
    ap.add_argument("--epochs", type=float, default=2)
    ap.add_argument("--max-steps", type=int, default=None)
    ap.add_argument("--batch", type=int, default=8)
    ap.add_argument("--grad-accum", type=int, default=2, help="실제 배치 = batch × grad-accum (6GB에서 16을 한 번에 올리면 공유 메모리로 넘쳐 매우 느려짐)")
    ap.add_argument("--no-grad-ckpt", action="store_true", help="그래디언트 체크포인팅 끄기 (빠르지만 메모리를 더 씀)")
    ap.add_argument("--log-every", type=int, default=10)
    ap.add_argument("--lr", type=float, default=5e-4)
    ap.add_argument("--warmup", type=int, default=200)
    ap.add_argument("--rank", type=int, default=32)
    ap.add_argument("--eval-every", type=int, default=500)
    ap.add_argument("--eval-per-level", type=int, default=30)
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--seed", type=int, default=0)
    a = ap.parse_args()

    from peft import LoraConfig, get_peft_model
    from transformers import WhisperForConditionalGeneration, WhisperProcessor, get_linear_schedule_with_warmup
    torch.manual_seed(a.seed); random.seed(a.seed)
    name = a.name or f"small-lora-{datetime.now():%Y%m%d-%H%M}"
    out_dir = HERE / "checkpoints" / name
    out_dir.mkdir(parents=True, exist_ok=True)
    log = open(out_dir / "train_log.jsonl", "a", encoding="utf-8")

    def note(**kv):
        kv["t"] = datetime.now().isoformat(timespec="seconds"); log.write(json.dumps(kv, ensure_ascii=False) + "\n"); log.flush()
        print(json.dumps(kv, ensure_ascii=False), flush=True)

    proc = WhisperProcessor.from_pretrained(a.base)
    proc.tokenizer.set_prefix_tokens(language="en", task="transcribe", predict_timestamps=False)
    model = WhisperForConditionalGeneration.from_pretrained(a.base)
    model.config.apply_spec_augment, model.config.mask_time_prob = True, 0.05   # 짧은 시간 구간을 가려 과적합을 줄임
    model.generation_config.forced_decoder_ids = None
    model = get_peft_model(model, LoraConfig(r=a.rank, lora_alpha=2 * a.rank, lora_dropout=0.05,
                                             target_modules=["q_proj", "k_proj", "v_proj", "out_proj", "fc1", "fc2"]))
    if not a.no_grad_ckpt:
        model.gradient_checkpointing_enable(gradient_checkpointing_kwargs={"use_reentrant": False})
    model.print_trainable_parameters()
    model.cuda().train()

    train = [json.loads(l) for l in (DATA / "training" / "manifest.clean.jsonl").read_text(encoding="utf-8").splitlines()]
    start_id = proc.tokenizer.convert_tokens_to_ids("<|startoftranscript|>")
    dl = DataLoader(Segments(train, DATA / "training", proc), batch_size=a.batch, shuffle=True, num_workers=a.workers,
                    collate_fn=functools.partial(collate, start_id=start_id), persistent_workers=a.workers > 0)
    steps = a.max_steps or math.ceil(len(dl) * a.epochs / a.grad_accum)   # 옵티마이저 스텝 수
    opt = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=a.lr, weight_decay=0.01)
    sched = get_linear_schedule_with_warmup(opt, a.warmup, steps)
    ev = eval_rows(a.eval_per_level, a.seed)
    note(event="start", name=name, base=a.base, train_segments=len(train), train_hours=round(sum(r["duration"] for r in train) / 3600, 1),
         steps=steps, batch=a.batch, grad_accum=a.grad_accum, lr=a.lr, rank=a.rank, eval_segments=len(ev))
    w, by = evaluate(model, proc, ev); note(event="eval", step=0, wer=w, by_level=by)

    step, micro, t0, run_loss = 0, 0, time.time(), []
    while step < steps:
        for batch in dl:
            with torch.autocast("cuda", dtype=torch.bfloat16):
                loss = model(input_features=batch["input_features"].cuda(), labels=batch["labels"].cuda()).loss
            (loss / a.grad_accum).backward()
            run_loss.append(loss.item()); micro += 1
            if micro % a.grad_accum: continue
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            opt.step(); sched.step(); opt.zero_grad(set_to_none=True)
            step += 1
            if step % a.log_every == 0:
                note(event="train", step=step, loss=round(sum(run_loss) / len(run_loss), 4), lr=sched.get_last_lr()[0],
                     sec_per_step=round((time.time() - t0) / step, 3), gpu_gb=round(torch.cuda.max_memory_allocated() / 1e9, 2),
                     eta_min=round((time.time() - t0) / step * (steps - step) / 60, 1))
                run_loss = []
            if step % a.eval_every == 0 or step == steps:
                w, by = evaluate(model, proc, ev); note(event="eval", step=step, wer=w, by_level=by)
                model.save_pretrained(out_dir / "adapter")
            if step >= steps: break

    # LoRA를 합쳐 faster-whisper(CTranslate2) 형식으로 — 기준선과 같은 eval_local.py로 비교하기 위해
    merged = model.merge_and_unload()
    merged.save_pretrained(out_dir / "merged"); proc.save_pretrained(out_dir / "merged")
    from ctranslate2.converters import TransformersConverter
    TransformersConverter(str(out_dir / "merged"), copy_files=["tokenizer.json", "preprocessor_config.json"]).convert(
        str(out_dir / "ct2"), quantization="float16", force=True)
    note(event="done", steps=step, minutes=round((time.time() - t0) / 60, 1), ct2=str(out_dir / "ct2"))


if __name__ == "__main__":
    main()
