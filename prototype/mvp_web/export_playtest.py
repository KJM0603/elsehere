"""플레이 테스트 결과를 zip 하나로 묶는다 — 팀원이 플레이한 뒤 이것만 실행해서 나온 zip을 AI 담당에게 보낸다.

    python prototype/mvp_web/export_playtest.py --name minsu

만들어지는 파일: prototype/mvp_web/playtest-<이름>-<시각>.zip (git에서 제외)
형식은 docs/ai-data-collection.md 7절 (export_ai_data.py와 같음): 동의 창에서 체크한 뒤의 기록만, 녹음은 녹음 동의까지 한 경우만,
사용자 id는 가명. 이름(--name)은 meta.json에만 들어간다 (AI 담당이 누구 zip인지 알고 9.1 정보와 맞추려고).
만든 뒤 7절 형식 검사(ai/tools/check_ai_export.py)를 바로 돌리고, 9.5절 목표량 대비 얼마나 했는지 보여 준다.
API 키(.env)와 사용자 파일(data/users)은 담지 않는다.
"""
import argparse, re, sys
from collections import Counter
from datetime import date, datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent.parent / "ai" / "tools"))
from export_ai_data import build   # noqa: E402

GOALS = {"음성 턴": 100, "진상판 학습자 문장": 40, "일반판 대화": 4, "진상판 대화": 3}   # 9.5절 1인당 (첫 주)


def main():
    ap = argparse.ArgumentParser(description="플레이 테스트 결과 묶기 (7절 형식)")
    ap.add_argument("--name", required=True, help="본인 이름 (영문 소문자·숫자, 예: minsu)")
    a = ap.parse_args()
    if not re.fullmatch(r"[a-z0-9_-]{1,32}", a.name):
        sys.exit("--name은 영문 소문자·숫자로 적어 주세요 (예: minsu)")
    out = HERE / f"playtest-{a.name}-{datetime.now():%Y%m%d-%H%M}.zip"
    meta, rows = build("2000-01-01", date.today().isoformat(), out, {"name": a.name})
    if not rows:
        out.unlink(missing_ok=True)
        sys.exit("담긴 기록이 없습니다. 게임 첫 화면의 동의 창에서 두 항목을 체크했는지 확인하고 플레이해 주세요.\n"
                 "(동의를 바꾸려면 주소 끝에 ?collect를 붙여 다시 열기)")

    turns = [r for r in rows if r["kind"] == "turn"]
    starts = Counter(r["play_mode"] for r in rows if r["kind"] == "start")
    done = {"음성 턴": sum(r["input_mode"] in ("voice", "voice_edited") for r in turns),
            "진상판 학습자 문장": sum(r["play_mode"] == "troll" for r in turns),
            "일반판 대화": starts.get("normal", 0), "진상판 대화": starts.get("troll", 0)}
    print(f"만들었습니다: {out}  ({out.stat().st_size / 1e6:.1f}MB)")
    print(f"  대화 {sum(starts.values())}개, 턴 {len(turns)}개, 녹음 {meta['recordings']}개")
    print("  목표량 (docs/ai-data-collection.md 9.5, 1인당):")
    for k, goal in GOALS.items():
        print(f"    {'✅' if done[k] >= goal else '  '} {k} {done[k]}/{goal}")
    if starts.get(None):
        print(f"  ※ 플레이 모드 표시가 없는 대화 {starts[None]}개: 주소에 ?play=normal 또는 ?play=troll을 붙여 주세요.")
    if not meta["recordings"]:
        print("  ※ 녹음이 없어요: 동의 창의 녹음 항목을 체크하고 🎤로 말해 주세요.")

    import check_ai_export   # 7절 형식 검사 (Spring이 만든 zip과 같은 검사)
    print("\n형식 검사:")
    sys.argv = ["check_ai_export.py", str(out)]
    if check_ai_export.main():
        print("\n형식 검사에 실패했어요. 이 화면을 AI 담당에게 같이 보내 주세요.")
    else:
        print(f"\n이 파일을 AI 담당에게 보내 주세요 (메신저·드라이브, git에는 올리지 않기): {out.name}")


if __name__ == "__main__":
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding="utf-8")
    main()
