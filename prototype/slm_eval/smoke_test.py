"""모델 없이 하네스(파싱, 검증, 집계, CSV)가 도는지 확인하는 스모크 테스트: python smoke_test.py"""
import json, tempfile
from pathlib import Path

import backends, run_eval

OUTS = [
    '{"intent":"x","keywords":["a"],"say_this":["Hi there."],"npc_response":"Sure.","goal_success":false}',
    '```json\n{"intent":"x","keywords":["a"],"say_this":["안녕"],"npc_response":"Sure.","goal_success":true}\n```',
    "sorry, I cannot",
]


class Fake:
    n = 0

    def generate(self, system, user, schema):
        Fake.n += 1
        return OUTS[Fake.n % 3], {"latency_s": 0.1 * Fake.n, "in_tokens": 1, "out_tokens": 1}


backends.make = lambda spec, constrain: Fake()
cases = json.loads((Path(__file__).parent / "testset.json").read_text(encoding="utf-8"))["cases"]
assert len(cases) >= 25 and len({c["id"] for c in cases}) == len(cases)
rows = run_eval.run_model("fake", cases[:6], False, True)
assert any(r["parse_strict"] for r in rows) and any(not r["parse_lenient"] for r in rows)
assert any(r["parse_lenient"] and not r["parse_strict"] for r in rows)
print(run_eval.summarize(rows))
with tempfile.TemporaryDirectory() as d:
    run_eval.write_csv(Path(d) / "cases.csv", rows)
print("OK")
