"""플레이 테스트 결과를 zip 하나로 묶는다 (대화 기록 + 동의한 음성 녹음).

    python prototype/mvp_web/export_playtest.py --name minsu

만들어지는 파일: prototype/mvp_web/playtest-<이름>-<시각>.zip (git에서 제외)
담기는 것: logs/turns.jsonl (대화·인식 기록), data/recordings/ (녹음 수집에 동의한 음성), meta.json
API 키(.env)와 사용자 기록(data/users)은 담지 않는다.
"""
import argparse, json, re, sys, zipfile
from collections import Counter
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent


def main():
    ap = argparse.ArgumentParser(description="플레이 테스트 결과 묶기")
    ap.add_argument("--name", required=True, help="본인 이름 (영문 소문자·숫자, 예: minsu)")
    a = ap.parse_args()
    if not re.fullmatch(r"[a-z0-9_-]{1,32}", a.name):
        sys.exit("--name은 영문 소문자·숫자로 적어 주세요 (예: minsu)")
    log = HERE / "logs" / "turns.jsonl"
    if not log.exists():
        sys.exit("대화 기록이 없습니다. 먼저 server.py를 켜고 플레이해 주세요.")
    rows = [json.loads(l) for l in log.read_text(encoding="utf-8").splitlines() if l.strip()]
    turns = [r for r in rows if r.get("kind") == "turn"]
    modes = Counter(r.get("play_mode") or "표시 없음" for r in turns)
    recs = [p for p in (HERE / "data" / "recordings").rglob("*") if p.is_file()] if (HERE / "data" / "recordings").exists() else []

    out = HERE / f"playtest-{a.name}-{datetime.now():%Y%m%d-%H%M}.zip"
    meta = {"name": a.name, "created": datetime.now().isoformat(timespec="seconds"), "turns": len(turns),
            "turns_by_mode": dict(modes), "stt": sum(r.get("kind") == "stt" for r in rows), "recordings": len(recs)}
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        z.write(log, "logs/turns.jsonl")
        for p in recs:
            z.write(p, p.relative_to(HERE).as_posix())
        z.writestr("meta.json", json.dumps(meta, ensure_ascii=False, indent=1))

    print(f"만들었습니다: {out}  ({out.stat().st_size / 1e6:.1f}MB)")
    print(f"  대화 {len(turns)}턴 ({', '.join(f'{k} {v}' for k, v in modes.items())}), 음성 인식 {meta['stt']}번, 녹음 파일 {len(recs)}개")
    if "troll" not in modes:
        print("  ※ 진상 손님 판(?play=troll) 기록이 없어요. 2판도 해 주세요.")
    if "normal" not in modes:
        print("  ※ 평소 판(?play=normal) 기록이 없어요. 1판도 해 주세요.")


if __name__ == "__main__":
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding="utf-8")
    main()
