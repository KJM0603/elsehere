"""녹음 키트(record_kit.html)에서 팀원이 보낸 zip을 검사하고 한곳에 모은다.

  python -I -X utf8 import_kit.py stt-kit-maple7-20261022-1830.zip                 검사 후 ~/data/record_kit 에 합치기
  python -I -X utf8 import_kit.py --check stt-kit-*.zip                            검사만
  python -I -X utf8 import_kit.py --dest D:/data/record_kit stt-kit-*.zip

모으는 곳의 구조는 프로토타입 녹음(mvp_web data/recordings)과 같다:
  <dest>/data/recordings/manifest.jsonl, <dest>/data/recordings/<script|free>/<별명>/<id>.<ext>, <dest>/meta/<별명>-<시각>.json
같은 별명·같은 문장을 다시 받으면 녹음 파일을 덮어쓰고 manifest에 줄을 더한다 (읽는 쪽이 마지막 줄을 쓴다).
출력은 집계만 — 녹음과 문장 내용은 찍지 않는다 (수집 계약 5절). 압축 해제는 zip 안의 정해진 경로만 받는다.
"""
import argparse
import json
import re
import sys
import zipfile
from datetime import datetime
from pathlib import Path

SLUG = re.compile(r"[a-z0-9_-]{2,24}")
FILE = re.compile(r"data/recordings/(script|free)/([a-z0-9_-]{2,24})/([a-z0-9]{2,8})\.(webm|m4a|ogg)")
KIT_VERSIONS = {"kit-v1"}


def check(zpath):
    """zip 하나 → (meta, manifest 줄 목록, 문제 목록)"""
    problems = []
    with zipfile.ZipFile(zpath) as z:
        names = set(z.namelist())
        if "meta.json" not in names or "data/recordings/manifest.jsonl" not in names:
            return None, [], ["meta.json 또는 manifest.jsonl이 없음 — 녹음 키트 zip이 아님"]
        meta = json.loads(z.read("meta.json"))
        rows = [json.loads(l) for l in z.read("data/recordings/manifest.jsonl").decode("utf-8").splitlines() if l.strip()]
        if meta.get("kit") not in KIT_VERSIONS:
            problems.append(f"모르는 키트 버전 {meta.get('kit')}")
        if not (meta.get("consent") or {}).get("voice"):
            problems.append("녹음 동의 표시 없음")
        who = meta.get("speaker", "")
        if not SLUG.fullmatch(who):
            problems.append("별명 형식이 다름")
        seen = set()
        for r in rows:
            m = FILE.fullmatch(r.get("file", ""))
            if not m or m.group(1) != r.get("kind") or m.group(2) != who or m.group(3) != r.get("prompt"):
                problems.append(f"{r.get('prompt')}: 파일 경로가 형식과 다름"); continue
            if r["file"] not in names:
                problems.append(f"{r['prompt']}: 녹음 파일 없음"); continue
            if z.getinfo(r["file"]).file_size != r.get("bytes"):
                problems.append(f"{r['prompt']}: 크기가 manifest와 다름")
            if r["prompt"] in seen:
                problems.append(f"{r['prompt']}: 같은 문장이 두 번")
            seen.add(r["prompt"])
            if r["kind"] == "script" and not r.get("text"):
                problems.append(f"{r['prompt']}: 대본인데 정답 문장 없음")
        extra = names - {"meta.json", "data/recordings/manifest.jsonl"} - {r.get("file") for r in rows}
        if extra:
            problems.append(f"manifest에 없는 파일 {len(extra)}개 (가져오지 않음)")
    return meta, rows, problems


def summary(meta, rows):
    sec = sum((r.get("rec_ms") or 0) for r in rows) / 1000
    script = sum(r["kind"] == "script" for r in rows)
    free = sum(r["kind"] == "free" for r in rows)
    mimes = sorted({r.get("mime", "") for r in rows})
    return (f"별명 {meta.get('speaker')} · 대본 {script} · 자유 발화 {free} / 전체 {meta.get('counts', {}).get('total_prompts')} · "
            f"녹음 {sec / 60:.1f}분 · 형식 {', '.join(mimes)} · 동의 {meta.get('consent', {}).get('version')} {meta.get('consent', {}).get('at')}")


def install(zpath, meta, rows, dest):
    rec_dir = dest / "data" / "recordings"
    rec_dir.mkdir(parents=True, exist_ok=True)
    (dest / "meta").mkdir(exist_ok=True)
    with zipfile.ZipFile(zpath) as z:
        for r in rows:
            out = dest / r["file"]
            out.parent.mkdir(parents=True, exist_ok=True)
            for old in out.parent.glob(f"{r['prompt']}.*"):   # 다른 형식으로 다시 녹음한 것
                old.unlink()
            out.write_bytes(z.read(r["file"]))
    with open(rec_dir / "manifest.jsonl", "a", encoding="utf-8") as m:
        for r in rows:
            m.write(json.dumps({**r, "kit": meta.get("kit"), "source_zip": Path(zpath).name}, ensure_ascii=False) + "\n")
    stamp = re.sub(r"[^0-9]", "", meta.get("made", ""))[:12] or datetime.now().strftime("%Y%m%d%H%M")
    (dest / "meta" / f"{meta['speaker']}-{stamp}.json").write_text(
        json.dumps({**meta, "source_zip": Path(zpath).name, "imported": datetime.now().isoformat(timespec="seconds")},
                   ensure_ascii=False, indent=1), encoding="utf-8")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("zips", nargs="+")
    ap.add_argument("--dest", type=Path, default=Path.home() / "data" / "record_kit")
    ap.add_argument("--check", action="store_true", help="검사만 하고 합치지 않음")
    a = ap.parse_args()
    bad = 0
    for zp in a.zips:
        meta, rows, problems = check(zp)
        print(f"\n{Path(zp).name}")
        if meta:
            print("  " + summary(meta, rows))
        for p in problems:
            print("  문제: " + p)
        if problems or not meta:
            bad += 1; continue
        if not a.check:
            install(zp, meta, rows, a.dest)
            print(f"  → {a.dest}에 합침")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
