"""실사용 데이터 내보내기 zip이 docs/ai-data-collection.md 7절 형식(계약)과 8절 체크리스트를 지키는지 검사한다.
Spring이 만든 zip과 프로토타입(prototype/mvp_web/export_ai_data.py)이 만든 zip 모두 같은 검사를 통과해야 한다.

    python ai/tools/check_ai_export.py ai-data-20261021-20261027.zip
    python ai/tools/check_ai_export.py ai-data.zip --forbid ids.txt   # ids.txt: 내보내기에 나오면 안 되는 실제 계정 id·이메일 (줄마다)

통과하면 0, 하나라도 어기면 1로 끝난다. 코드로 확인할 수 없는 항목(동의 기본 꺼짐, 철회 시 삭제, .gitignore)은 끝에 따로 적는다.
"""
import argparse, io, json, re, struct, sys, wave, zipfile
from collections import Counter

COMMON = {"t": str, "kind": str, "user": str, "conv": (str, type(None)), "npc": (str, type(None)), "place": (str, type(None)),
          "state": (str, type(None)), "play_mode": (str, type(None)), "profile": str}
BY_KIND = {
    "start": {"greeting": str},
    "stt": {"utt_id": str, "text": str, "error": (str, type(None)), "scene_words": list, "file": (str, type(None)), "mime": str,
            "bytes": int, "rec_ms": (int, type(None)), "latency_s": (int, float, type(None)), "retry_of": (str, type(None)),
            "mic": (str, type(None)), "platform": (str, type(None)), "usage": list},
    "turn": {"utt_id": (str, type(None)), "input_mode": str, "input": str, "raw": (str, type(None)), "english": (str, type(None)),
             "guard": bool, "guard_error": (str, type(None)), "guard_ignored": bool, "rude_count": int, "intent": (dict, type(None)),
             "transition": dict, "reply": str, "usage": list},
    "end": {"outcome": (str, type(None)), "ended_by_rude": bool, "turns": int},
}
# 없어도 되는 칸: 있으면 타입만 본다 (2026-10-20 프로토타입 추가 — guard_raw: 판정 모델의 원문 출력)
OPTIONAL = {"turn": {"guard_raw": (str, type(None))}}
T_FMT = re.compile(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$")
USER_FMT = re.compile(r"u_[0-9a-f]{12}$")
EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
RAW_ID = re.compile(r"\b[0-9a-f]{32}\b")   # 프로토타입 사용자 id 모양 (가명 처리를 빠뜨렸을 때)


def main():
    ap = argparse.ArgumentParser(description="실사용 데이터 zip 검사 (7·8절)")
    ap.add_argument("zip")
    ap.add_argument("--forbid", help="나오면 안 되는 문자열 목록 파일 (실제 계정 id·이메일·닉네임, 줄마다)")
    a = ap.parse_args()
    results = []   # (통과, 항목, 자세히)
    check = lambda ok, item, detail="": results.append((bool(ok), item, detail))

    z = zipfile.ZipFile(a.zip)
    names = set(z.namelist())
    check({"meta.json", "logs/turns.jsonl"} <= names, "zip 구조: meta.json, logs/turns.jsonl")
    if "logs/turns.jsonl" not in names:
        return report(results)
    raw = z.read("logs/turns.jsonl").decode("utf-8")
    rows, bad_json = [], 0
    for line in raw.splitlines():
        if line.strip():
            try:
                rows.append(json.loads(line))
            except ValueError:
                bad_json += 1
    check(not bad_json, "한 줄에 JSON 하나 (UTF-8)", f"읽지 못한 줄 {bad_json}")

    # 필드·타입
    probs = Counter()
    for r in rows:
        k = r.get("kind")
        if k not in BY_KIND:
            probs[f"알 수 없는 kind {k!r}"] += 1
            continue
        for f, ty in {**COMMON, **BY_KIND[k]}.items():
            if f not in r:
                probs[f"{k}: {f} 없음"] += 1
            elif not isinstance(r[f], ty) or (ty is int and isinstance(r[f], bool)):
                probs[f"{k}: {f} 타입 {type(r[f]).__name__}"] += 1
        for f, ty in OPTIONAL.get(k, {}).items():
            if f in r and not isinstance(r[f], ty):
                probs[f"{k}: {f} 타입 {type(r[f]).__name__}"] += 1
        if not T_FMT.match(str(r.get("t", ""))):
            probs["t 형식"] += 1
        if not USER_FMT.match(str(r.get("user", ""))):
            probs["user가 가명(u_ + 12자) 아님"] += 1
        if r.get("play_mode") not in ("normal", "troll", None):
            probs[f"play_mode 값 {r.get('play_mode')!r}"] += 1
        if k == "turn":
            if r.get("input_mode") not in ("voice", "text", "voice_edited"):
                probs[f"input_mode 값 {r.get('input_mode')!r}"] += 1
            if not {"from", "to"} <= set(r.get("transition") or {}):
                probs["turn: transition에 from/to 없음"] += 1
    check(not probs, "7절 필드 이름·타입·값", "; ".join(f"{p} ×{n}" for p, n in probs.most_common(8)))
    check([r["t"] for r in rows] == sorted(r["t"] for r in rows), "시각 순 정렬")

    stt = [r for r in rows if r.get("kind") == "stt"]
    turns = [r for r in rows if r.get("kind") == "turn"]
    utts = {r.get("utt_id") for r in stt}

    # 녹음 파일
    wav_bad, missing = [], []
    for r in stt:
        f = r.get("file")
        if not f:
            continue
        if f not in names:
            missing.append(f)
            continue
        try:
            with wave.open(io.BytesIO(z.read(f))) as w:
                if (w.getframerate(), w.getnchannels(), w.getsampwidth()) != (16000, 1, 2):
                    wav_bad.append(f"{f.rsplit('/', 1)[-1]}: {w.getframerate()}Hz {w.getnchannels()}ch {w.getsampwidth() * 8}bit")
        except (wave.Error, EOFError, struct.error) as e:
            wav_bad.append(f"{f.rsplit('/', 1)[-1]}: WAV 아님 ({e})")
    with_file = sum(bool(r.get("file")) for r in stt)
    check(not missing, "stt의 file이 zip 안에 실제로 있음", f"없는 파일 {len(missing)}: {missing[:3]}")
    check(not wav_bad, "녹음이 16kHz 모노 16비트 WAV", "; ".join(wav_bad[:3]))
    orphan = sorted(n for n in names if n.startswith("recordings/") and not n.endswith("/"))
    orphan = [n for n in orphan if n not in {r.get("file") for r in stt}]
    check(not orphan, "zip 안 녹음은 모두 stt 줄이 가리킴", f"가리키지 않는 파일 {len(orphan)}")
    # 같은 사용자 안에서 file 있음/없음이 섞이면 동의 기준이 흔들린 것일 수 있음 (경고만)
    mixed = [u for u in {r["user"] for r in stt} if len({bool(r.get("file")) for r in stt if r["user"] == u}) > 1]

    # 녹음 ↔ 턴 잇기, 다시 말하기
    voice_turns = [r for r in turns if r.get("input_mode") in ("voice", "voice_edited")]
    unlinked = [r for r in voice_turns if r.get("utt_id") not in utts]
    check(not unlinked, "음성 턴의 utt_id가 같은 값의 stt 줄과 이어짐", f"이어지지 않은 음성 턴 {len(unlinked)}/{len(voice_turns)}")
    text_with_utt = [r for r in turns if r.get("input_mode") == "text" and r.get("utt_id")]
    check(not text_with_utt, "타자 턴에는 utt_id 없음", f"{len(text_with_utt)}개")
    bad_retry = [r for r in stt if r.get("retry_of") and r["retry_of"] not in utts]
    check(not bad_retry, "retry_of가 같은 zip의 앞 녹음을 가리킴", f"{len(bad_retry)}개")

    # 무례 판정 세 경우 구분
    err_true = [r for r in turns if r.get("guard_error") and r.get("guard")]
    check(not err_true, "판정 실패(guard_error) 줄은 guard=false (AI 워커 규칙)", f"{len(err_true)}개")

    # 개인정보
    leaks = Counter()
    for m in EMAIL.findall(raw):
        leaks["이메일 모양 " + m[:3] + "…"] += 1
    for m in RAW_ID.findall(raw):
        leaks["32자 16진 id " + m[:6] + "…"] += 1
    if a.forbid:
        for s in (x.strip() for x in open(a.forbid, encoding="utf-8")):
            if s and s in raw:
                leaks["금지 목록 " + s[:3] + "…"] += 1
    check(not leaks, "이메일·실제 계정 id가 없음 (4.6)", "; ".join(f"{k} ×{n}" for k, n in leaks.most_common(5)))

    # meta.json
    if "meta.json" in names:
        meta = json.loads(z.read("meta.json"))
        cnt = Counter(r.get("kind") for r in rows)
        want = {k: cnt.get(k, 0) for k in BY_KIND}
        check({k: (meta.get("counts") or {}).get(k, 0) for k in BY_KIND} == want and meta.get("recordings") == with_file
              and meta.get("users") == len({r.get("user") for r in rows}),
              "meta.json 개수가 실제와 같음", f"meta {meta.get('counts')}, 녹음 {meta.get('recordings')}, 사용자 {meta.get('users')} / 실제 {want}, 녹음 {with_file}")
        check(meta.get("consent_version"), "meta.json에 동의 문구 버전")

    # 요약 (판단 재료)
    print(f"기록 {dict(Counter(r.get('kind') for r in rows))}  사용자 {len({r.get('user') for r in rows})}  녹음 {with_file}/{len(stt)}")
    print(f"턴 입력 방식 {dict(Counter(r.get('input_mode') for r in turns))}  플레이 모드 {dict(Counter(r.get('play_mode') for r in turns))}")
    print(f"무례 판정 true {sum(bool(r.get('guard')) for r in turns)} / 판정 실패 {sum(bool(r.get('guard_error')) for r in turns)} / 턴 {len(turns)}"
          f"  · 빈 인식 {sum(not r.get('text') for r in stt)} · 인식 실패 {sum(bool(r.get('error')) for r in stt)} · 다시 말하기 {sum(bool(r.get('retry_of')) for r in stt)}")
    if mixed:
        print(f"참고: 같은 사용자 안에서 녹음 있음/없음이 섞임 {len(mixed)}명 (동의를 중간에 바꿨으면 정상)")
    return report(results)


def report(results):
    print()
    for ok, item, detail in results:
        print(("  ✅ " if ok else "  ❌ ") + item + ("" if ok or not detail else f"  — {detail}"))
    print("\n  코드로 확인 못 하는 항목 (사람이 확인): 동의 기본 꺼짐 · 끄면 그 뒤 녹음 저장 안 됨 · 동의 기록에 버전·시각 · 철회 시 녹음 삭제 · 녹음·zip 경로 .gitignore · 출시 빌드 play_mode null")
    failed = sum(not ok for ok, _, _ in results)
    print(f"\n{'통과' if not failed else f'{failed}개 항목 실패'}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
