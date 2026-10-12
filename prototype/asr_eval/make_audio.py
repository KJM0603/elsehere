"""테스트셋 발화(slm_eval/testset.json)를 Windows TTS로 합성해 audio/<case_id>.wav를 만든다. (합성 음성이므로 실제 학습자 발화보다 쉬운 조건)
한글 구간은 Heami, 영어 구간은 Zira로 나눠 합성한 뒤 이어 붙인다.

  python make_audio.py            # jobs.json 생성 -> PowerShell로 합성 -> 이어 붙이기
"""
import json, re, subprocess, wave
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
PARTS, OUT = HERE / "audio_parts", HERE / "audio"
SEG = re.compile(r"[가-힣][가-힣\s,?!]*|[^가-힣]+")
VOICE = {"ko": "Microsoft Heami Desktop", "en": "Microsoft Zira Desktop"}


def main():
    cases = json.loads((HERE.parent / "slm_eval" / "testset.json").read_text(encoding="utf-8"))["cases"]
    PARTS.mkdir(exist_ok=True)
    OUT.mkdir(exist_ok=True)
    jobs, order = [], {}
    for c in cases:
        text = c["user_input"].replace("...", ",")
        for i, m in enumerate(s.strip() for s in SEG.findall(text)):
            if not re.search(r"\w", m):
                continue
            lang = "ko" if re.search(r"[가-힣]", m) else "en"
            f = f"{c['id']}_{i:02d}.wav"
            jobs.append({"file": f, "voice": VOICE[lang], "text": m})
            order.setdefault(c["id"], []).append(f)
    (PARTS / "jobs.json").write_text(json.dumps(jobs, ensure_ascii=False), encoding="utf-8")
    subprocess.run(["powershell", "-NoProfile", "-File", str(HERE / "make_audio.ps1")], check=True)

    gap = np.zeros(int(16000 * 0.25), dtype=np.int16)  # 조각 사이 0.25초
    for cid, files in order.items():
        chunks = []
        for f in files:
            with wave.open(str(PARTS / f)) as w:
                assert w.getframerate() == 16000 and w.getnchannels() == 1
                chunks += [np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16), gap]
        audio = np.concatenate(chunks[:-1])
        with wave.open(str(OUT / f"{cid}.wav"), "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
            w.writeframes(audio.tobytes())
    print(f"{len(order)} wav files -> {OUT}")


if __name__ == "__main__":
    main()
