"""실사용 데이터를 docs/ai-data-collection.md 7절 형식의 zip으로 내보낸다 (프로토타입에서 계약을 먼저 시험하는 용도).

    python prototype/mvp_web/export_ai_data.py --from 2026-10-20 --to 2026-10-27
    python ai/tools/check_ai_export.py prototype/mvp_web/ai-data-20261020-20261027.zip   # 8절 체크리스트 검사

- 대화 기록 동의(consent.text)가 켜진 사용자의, 동의한 뒤의 기록만 담는다. 녹음은 녹음 동의(consent.voice)까지 켜진 경우만.
- 사용자 id는 가명(u_ + sha256(id + 비밀값) 앞 12자)으로 바꾼다. 비밀값은 data/export_salt.txt (처음 실행 때 만듦, git 제외).
- 프로토타입 기록(logs/turns.jsonl)의 의도 모양은 AI 워커 응답 모양({id, ids, slots, error})으로 바꿔 담는다.
만들어지는 파일: prototype/mvp_web/ai-data-<from>-<to>.zip (git에서 제외)
"""
import argparse, hashlib, json, secrets, sys, zipfile
from collections import Counter
from datetime import date, datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
LOG = HERE / "logs" / "turns.jsonl"
USERS = HERE / "data" / "users"
SALT = HERE / "data" / "export_salt.txt"
KINDS = ("start", "stt", "turn", "end")


def consent_since(u: dict) -> str | None:
    """대화 기록 동의가 마지막으로 이어서 켜져 있던 구간의 시작 시각 (지금 꺼져 있으면 None)."""
    since = None
    for c in u.get("consent_log", []):
        if c.get("text"):
            since = since or c["t"]
        else:
            since = None
    return since if (u.get("consent") or {}).get("text") else None


def worker_intent(it: dict | None) -> dict | None:
    """프로토타입 의도 결과 → AI 워커 /v1/judge 응답의 intent 모양."""
    if not it:
        return None
    ids = it.get("intents") or [it.get("intent", "unclear")]
    slots = {}
    if "items" in it:
        slots["items"] = [{"name": x.get("name"), "iced": bool(x.get("iced")), "qty": int(x.get("qty") or 1)} for x in it.get("items") or []]
    if "choice" in it:
        slots["choice"] = it.get("choice")
    return {"id": ids[0], "ids": ids, "slots": slots, "error": it.get("error")}


def build(start: str, end: str, out: Path, extra_meta: dict | None = None) -> tuple[dict, list]:
    """기간 [start, end]의 동의한 기록을 7절 형식 zip(out)으로. 반환: (meta, 담은 줄). export_playtest.py도 이걸 부른다."""
    if not LOG.exists():
        sys.exit("기록이 없습니다 (logs/turns.jsonl). 먼저 server.py를 켜고 플레이해 주세요.")
    SALT.parent.mkdir(parents=True, exist_ok=True)
    if not SALT.exists():
        SALT.write_text(secrets.token_hex(16), encoding="utf-8")
    salt = SALT.read_text(encoding="utf-8").strip()
    pseudo = lambda uid: "u_" + hashlib.sha256((uid + salt).encode()).hexdigest()[:12]

    users = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in USERS.glob("*.json")} if USERS.exists() else {}
    since = {uid: consent_since(u) for uid, u in users.items()}
    voice = {uid: bool((u.get("consent") or {}).get("voice")) for uid, u in users.items()}

    rows, broken = [], 0
    for l in LOG.read_text(encoding="utf-8").splitlines():
        try:
            rows.append(json.loads(l)) if l.strip() else None
        except ValueError:   # 예전에 동시에 쓰다 잘린 줄
            broken += 1
    if broken:
        print(f"(읽지 못한 기록 줄 {broken}개는 건너뜀)")
    lo, hi = start, end + "T99"
    keep = [r for r in rows if r.get("kind") in KINDS and lo <= r["t"] <= hi
            and since.get(r.get("user") or "") and r["t"] >= since[r["user"]]]
    # 대화별로 플레이 모드·구성 이름 (녹음 기록에는 없어서 같은 대화의 다른 줄에서 채움)
    conv_mode, conv_profile, last_profile = {}, {}, "unknown"
    for r in rows:
        if r.get("conv") and r.get("kind") == "start":
            conv_mode[r["conv"]] = r.get("play_mode")
        if r.get("conv") and r.get("profile"):
            conv_profile.setdefault(r["conv"], r["profile"])

    out_rows, files = [], {}
    for r in sorted(keep, key=lambda r: r["t"]):
        k, c = r["kind"], r.get("conv")
        last_profile = r.get("profile") or conv_profile.get(c) or last_profile
        base = {"t": r["t"], "kind": k, "user": pseudo(r["user"]), "conv": c, "npc": r.get("npc"), "place": r.get("place"),
                "state": r.get("state"), "play_mode": r.get("play_mode", conv_mode.get(c)) or conv_mode.get(c), "profile": last_profile}
        if k == "start":
            row = {**base, "greeting": r.get("greeting", ""), "level": r.get("level")}
        elif k == "stt":
            if not r.get("utt_id"):   # 계약 이전 기록 (녹음 id 없음)
                continue
            f = None
            src = HERE / r["saved"] if r.get("saved") else None
            if src and voice.get(r["user"]) and src.exists():
                f = f"recordings/{base['user']}/{src.name}"
                files[f] = src
            row = {**base, **{x: r.get(x) for x in ("utt_id", "text", "error", "mime", "bytes", "rec_ms", "latency_s", "retry_of", "mic", "platform")},
                   "scene_words": r.get("scene_words") or [], "file": f, "usage": r.get("usage") or []}
        elif k == "turn":
            if "input_mode" not in r:
                continue
            tr = r.get("transition") or {}
            row = {**base, "state": tr.get("from", r.get("state")), "utt_id": r.get("utt_id"), "input_mode": r["input_mode"],
                   "input": r.get("input", ""), "raw": r.get("raw"), "english": r.get("english"), "guard": bool(r.get("guard")),
                   "guard_error": r.get("guard_error"), "guard_raw": r.get("guard_raw"), "guard_ignored": bool(r.get("guard_ignored")), "rude_count": int(r.get("rude_count") or 0),
                   "intent": worker_intent(r.get("intent")), "transition": {"from": tr.get("from"), "to": tr.get("to")},
                   "reply": r.get("reply", ""), "usage": r.get("usage") or []}
        else:
            if "ended_by_rude" not in r:
                continue
            row = {**base, "outcome": r.get("outcome"), "ended_by_rude": bool(r["ended_by_rude"]), "turns": int(r.get("turns") or 0)}
        out_rows.append(row)

    counts = Counter(r["kind"] for r in out_rows)
    meta = {"exported_at": datetime.now().isoformat(timespec="seconds"), "from": start, "to": end, "consent_version": "v1",
            "counts": {k: counts.get(k, 0) for k in KINDS}, "users": len({r["user"] for r in out_rows}), "recordings": len(files),
            "source": "prototype/mvp_web", **(extra_meta or {})}
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("meta.json", json.dumps(meta, ensure_ascii=False, indent=1))
        z.writestr("logs/turns.jsonl", "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in out_rows))
        for name, src in files.items():
            z.write(src, name)
    return meta, out_rows


def main():
    ap = argparse.ArgumentParser(description="실사용 데이터 내보내기 (7절 형식)")
    ap.add_argument("--from", dest="start", required=True, help="시작 날짜 YYYY-MM-DD (그날 포함)")
    ap.add_argument("--to", dest="end", default=date.today().isoformat(), help="끝 날짜 YYYY-MM-DD (그날 포함, 기본 오늘)")
    a = ap.parse_args()
    out = HERE / f"ai-data-{a.start.replace('-', '')}-{a.end.replace('-', '')}.zip"
    meta, out_rows = build(a.start, a.end, out)
    print(f"만들었습니다: {out.relative_to(HERE.parent.parent)}  기록 {dict(meta['counts'])}, 사용자 {meta['users']}, 녹음 {meta['recordings']}")
    if not out_rows:
        print("담긴 기록이 없습니다: 동의 창에서 체크한 뒤 플레이한 기록만 들어갑니다.")


if __name__ == "__main__":
    main()
