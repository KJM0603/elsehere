"""STT 관문 지표 (docs/ai-plan/README.md 트랙 B): 메뉴·수량·부정어 보존, 번역 둔갑 후보.
모두 eval_local.words()로 정규화한 단어 위에서 센다. 메뉴·수량·부정어는 영어 문장에서만 모은다(summarize_terms). 정답에 있던 것이 빠진 수(missing)와 정답에 없던 것이 생긴 수(extra)를 따로 둔다
— 부정어가 생기면 뜻이 뒤집히고, 메뉴가 생기면 주문이 바뀐다.

  메뉴    prototype/mvp_web/places/*.json의 catalog 이름 + hot·iced. 복수형(lattes)은 같은 것으로 본다
  수량    숫자, one~twelve·dozen·couple·half (단어와 숫자를 같은 것으로)
  부정어  not·no·never·nothing·none·nobody·nowhere·neither·nor·without (정규화가 don't를 do not으로 푼다)
  번역 둔갑  정답에 한글이 있는데 인식에 한글이 없을 때, 인식 단어 대부분이 영어 사전 단어면 "번역", 아니면 "로마자".
          자동 판정은 후보일 뿐이고 확정은 사람이 듣고 한다
"""
import json
import re
from collections import Counter
from functools import lru_cache
from pathlib import Path

from eval_local import words

PLACES = Path(__file__).resolve().parent.parent / "mvp_web" / "places"
HANGUL = re.compile(r"[가-힣]")
NUMBER_WORDS = {"one": "1", "two": "2", "three": "3", "four": "4", "five": "5", "six": "6", "seven": "7", "eight": "8",
                "nine": "9", "ten": "10", "eleven": "11", "twelve": "12", "dozen": "12", "couple": "2", "half": "0.5"}
NEGATIONS = {"not", "no", "never", "nothing", "none", "nobody", "nowhere", "neither", "nor", "without"}
MENU_OPTIONS = ["hot", "iced"]


def _stem(w):
    if len(w) > 3 and w.endswith("es") and w[:-2].endswith(("ch", "sh", "x", "s")):
        return w[:-2]
    if len(w) > 3 and w.endswith("s") and not w.endswith("ss"):
        return w[:-1]
    return w


@lru_cache(maxsize=1)
def menu_phrases():
    names = set(MENU_OPTIONS)
    for f in sorted(PLACES.glob("*.json")):
        names |= set(json.loads(f.read_text(encoding="utf-8")).get("scenario", {}).get("catalog", {}))
    return sorted({tuple(_stem(w) for w in words(n)) for n in names}, key=len, reverse=True)


def _menu_counts(ws):
    ws = [_stem(w) for w in ws]
    c, i = Counter(), 0
    while i < len(ws):   # 긴 이름부터 맞춘다 (hot chocolate이 hot보다 먼저)
        for p in menu_phrases():
            if tuple(ws[i:i + len(p)]) == p:
                c[" ".join(p)] += 1; i += len(p); break
        else:
            i += 1
    return c


def _quantity_counts(ws):
    return Counter(NUMBER_WORDS.get(w, w) for w in ws if w in NUMBER_WORDS or re.fullmatch(r"\d+(\.\d+)?", w))


def _negation_counts(ws):
    return Counter(w for w in ws if w in NEGATIONS)


def _diff(ref, hyp):
    return {"ref": sum(ref.values()), "missing": sum((ref - hyp).values()), "extra": sum((hyp - ref).values())}


def term_errors(ref, hyp):
    """정답 하나와 인식 하나 → {menu|quantity|negation: {ref, missing, extra}}"""
    r, h = words(ref), words(hyp)
    return {"menu": _diff(_menu_counts(r), _menu_counts(h)),
            "quantity": _diff(_quantity_counts(r), _quantity_counts(h)),
            "negation": _diff(_negation_counts(r), _negation_counts(h))}


def translation_flag(ref, hyp):
    """정답에 한글이 있는데 인식에 한글이 없으면 '번역' 또는 '로마자', 아니면 None"""
    if not HANGUL.search(ref) or HANGUL.search(hyp):
        return None
    from wordfreq import zipf_frequency
    ws = [w for w in words(hyp) if w.isalpha()]
    if not ws:
        return "로마자"
    english = sum(zipf_frequency(w, "en") >= 3.0 for w in ws) / len(ws)
    return "번역" if english >= 0.8 else "로마자"


def summarize_terms(rows):
    """score()가 붙인 terms·translation을 모아 {menu|quantity|negation: {ref, missing, extra}, translation: {번역, 로마자, ko_ref}}.
    메뉴·수량·부정어는 영어 문장(정답에 한글 없음)에서만 센다 — 한영 혼합 문장은 영어로 적은 정답 후보(accept)가 골라져
    번역한 모델이 점수를 얻기 때문. 혼합 문장은 번역 둔갑으로만 본다."""
    out = {}
    for k in ("menu", "quantity", "negation"):
        t = [x["terms"][k] for x in rows if "terms" in x and not x["ko_ref"]]
        out[k] = {"ref": sum(x["ref"] for x in t), "missing": sum(x["missing"] for x in t), "extra": sum(x["extra"] for x in t)}
    flags = Counter(x.get("translation") for x in rows if x.get("ko_ref"))
    out["translation"] = {"번역": flags.get("번역", 0), "로마자": flags.get("로마자", 0), "ko_ref": sum(flags.values())}
    return out
