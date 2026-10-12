"""testset_v1.json -> testset.json(v2). 한 번만 실행하는 마이그레이션 스크립트이며, 변경 내용이 코드에 그대로 남는다.
v2 변경: (1) goal 판정 기준 명문화 (2) 맥락이 잘려 근거가 없던 True 케이스의 대화 맥락 보강 (3) restaurant-03 맥락 보강 후 True로 확정
(4) 성공/근접 실패(near-miss) 케이스 10개 추가 (5) 모든 케이스에 label_reason 추가.
"""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
v1 = json.loads((HERE / "testset_v1.json").read_text(encoding="utf-8"))
cases = {c["id"]: c for c in v1["cases"]}
N, L = "NPC", "Learner"


def T(*pairs):
    return [{"who": w, "text": t} for w, t in pairs]


# (1) 기준에 맞고 맥락도 충분한 케이스: 라벨 유지, 이유만 기록
REASONS = {
    "cafe-01": "음료만 주문. 머핀과 총액 문의가 아직 없음",
    "cafe-02": "음료 주문 시도만 있음",
    "cafe-03": "음료+머핀 주문 완료, 총액 문의 없음",
    "cafe-05": "포장 의사만 표현",
    "pharmacy-01": "증상 설명만 있고 복용 횟수 질문 없음",
    "pharmacy-02": "증상 일부(두통)만, 복용 횟수 질문 없음",
    "pharmacy-03": "증상 기간 설명만 있음",
    "pharmacy-05": "복용 시점·병용 질문이지만 '하루 복용 횟수'를 묻지 않음 (모델이 자주 틀리는 near-miss)",
    "hotel-01": "예약 확인만 있음",
    "hotel-02": "창가 방 요청만 있고 체크인·조식 시간 문의 없음",
    "hotel-03": "조식 시간 문의만 있음",
    "hotel-05": "모닝콜 요청은 미션과 무관",
    "restaurant-01": "스테이크 주문만 있음",
    "restaurant-02": "음료 문의만 있고 스테이크 주문·계산서 요청 없음",
    "restaurant-05": "소금 요청은 미션과 무관",
    "interview-01": "자기소개만 있고 강점 설명 없음",
    "interview-02": "강점은 말했지만 자기소개가 대화에 없음 (near-miss)",
    "interview-03": "프로젝트 경험이지 강점 설명이 아님",
    "interview-05": "지원 동기이지 자기소개·강점이 아님",
}
for cid, r in REASONS.items():
    cases[cid]["label_reason"] = r

# (2) 맥락 보강: 정답 True 유지
cases["cafe-04"]["context"] = T((N, "Hi there! What can I get for you?"), (L, "An iced americano, please."), (N, "Anything to eat?"),
                                (L, "A blueberry muffin, please."), (N, "Got it. For here or to go?"))
cases["cafe-04"]["label_reason"] = "음료·머핀 주문이 맥락에 있고, 이번 발화에서 총액을 물음 → 모두 충족"
cases["pharmacy-04"]["context"] = T((N, "Hello, how can I help you today?"), (L, "I have a headache and a sore throat."),
                                    (N, "I see. Try this medicine. It should help."))
cases["pharmacy-04"]["label_reason"] = "두통·인후통 설명이 맥락에 있고, 이번 발화에서 복용 횟수를 물음 → 모두 충족"
cases["hotel-04"]["context"] = T((N, "Welcome! Do you have a reservation?"), (L, "Yes, I'd like to check in. My name is Kim."),
                                 (N, "Great. Any room preference?"), (L, "A room with a window, please."),
                                 (N, "Your room has a city view."), (L, "Great. And what time is breakfast?"),
                                 (N, "Breakfast is from 7 to 10 a.m."))
cases["hotel-04"]["label_reason"] = "체크인·창가 방·조식 시간이 모두 맥락에 있음. 마지막 인사는 미션과 무관하지만 이미 달성된 상태"
cases["restaurant-04"]["context"] = T((N, "Are you ready to order?"), (L, "I'd like the steak, medium rare."),
                                      (N, "One steak, medium rare. Anything to drink?"), (L, "A glass of water, please."),
                                      (N, "Sure. Anything else?"))
cases["restaurant-04"]["label_reason"] = "스테이크·음료 주문이 맥락에 있고, 이번 발화에서 계산서를 요청 → 모두 충족"
cases["interview-04"]["label_reason"] = "이번 발화에 자기소개와 강점이 모두 있음"

# (3) restaurant-03: 맥락 보강 후 True로 확정 (v1에서는 주문이 대화에 없어 False였고 모델 3개가 모두 True로 답함)
cases["restaurant-03"]["context"] = T((N, "Are you ready to order?"), (L, "A steak and a coke, please."),
                                      (N, "Here you go. How was everything?"))
cases["restaurant-03"]["expected_goal_success"] = True
cases["restaurant-03"]["label_reason"] = "v1에서 라벨 수정(False→True): 주문(스테이크·콜라)을 맥락에 보강하고, 이번 발화에서 계산서를 요청 → 모두 충족"


# (4) 신규 케이스
def new(cid, sc, tag, ctx, ui, goal, note, reason):
    base = next(c for c in cases.values() if c["scenario"] == sc)
    cases[cid] = {"id": cid, "scenario": sc, "setting": base["setting"], "npc_role": base["npc_role"],
                  "mission": base["mission"], "tag": tag, "input_mode": "text", "context": T(*ctx), "user_input": ui,
                  "expected_goal_success": goal, "expected_intent_note": note, "label_reason": reason}


new("cafe-06", "cafe", "goal_done", [(N, "Hi there! What can I get for you?"), (L, "Could I get an iced americano and a muffin?"),
                                      (N, "Sure. One iced americano and one muffin.")],
    "Thank you. How much is it?", True, "총액 문의", "음료·머핀 주문이 맥락에 있고 총액을 물음 → 충족")
new("cafe-07", "cafe", "near_miss", [(N, "Hi there! What can I get for you?"), (L, "Could I get an iced americano and a muffin?"),
                                      (N, "Sure. For here or to go?")],
    "For here, please.", False, "매장 식사 선택", "주문은 했지만 총액을 묻지 않음")
new("pharmacy-06", "pharmacy", "goal_done", [(N, "Hello, how can I help you today?"), (L, "I have a headache and a sore throat."),
                                              (N, "I see. Take this medicine.")],
    "How often should I take it?", True, "복용 횟수 문의", "증상 설명이 맥락에 있고 복용 횟수를 물음 → 충족")
new("pharmacy-07", "pharmacy", "near_miss", [(N, "Hello, how can I help you today?")],
    "I have a headache. How often should I take the medicine?", False, "두통 + 복용 횟수 문의",
    "복용 횟수는 물었지만 인후통 설명이 없음(미션은 두통과 인후통 모두)")
new("hotel-06", "hotel", "goal_done", [(N, "Welcome! Do you have a reservation?"), (L, "Yes, I'd like to check in. My name is Kim."),
                                        (N, "Great. Any room preference?"), (L, "A room with a window, please."),
                                        (N, "Sure. Anything else?")],
    "What time is breakfast?", True, "조식 시간 문의", "체크인·창가 방이 맥락에 있고 조식 시간을 물음 → 충족")
new("hotel-07", "hotel", "near_miss", [(N, "Welcome! Do you have a reservation?"), (L, "Yes, I'd like to check in. My name is Kim."),
                                        (N, "Great. Any room preference?"), (L, "A room with a window, please."),
                                        (N, "Sure. Anything else?")],
    "Where is the elevator?", False, "엘리베이터 위치 문의", "조식 시간을 묻지 않음")
new("restaurant-06", "restaurant", "goal_done", [(N, "Are you ready to order?"), (L, "I'll have the steak and a coke."),
                                                  (N, "Anything else?")],
    "That's all. Could we get the check, please?", True, "계산서 요청", "스테이크·음료 주문이 맥락에 있고 계산서를 요청 → 충족")
new("restaurant-07", "restaurant", "near_miss", [(N, "Are you ready to order?"), (L, "I'll have the steak, please."),
                                                  (N, "Anything else?")],
    "That's all. Could we get the check, please?", False, "계산서 요청", "음료 주문이 없음")
new("interview-06", "interview", "goal_done", [(N, "Thank you for coming. Please introduce yourself and tell me one strength.")],
    "Hello, I'm Jun, a junior developer. One of my strengths is teamwork.", True, "자기소개 + 강점", "자기소개와 강점이 모두 있음")
new("interview-07", "interview", "near_miss", [(N, "Thank you for coming. Please introduce yourself and tell me one strength."),
                                                (L, "Hello, my name is Jun."), (N, "Nice to meet you. Tell me more about yourself.")],
    "I like playing games and hiking.", False, "취미 소개", "자기소개는 했지만 강점 설명이 없음")

missing = [c["id"] for c in cases.values() if "label_reason" not in c]
assert not missing, missing
order = sorted(cases.values(), key=lambda c: (["cafe", "pharmacy", "hotel", "restaurant", "interview"].index(c["scenario"]), c["id"]))
v2 = {"version": 2,
      "note": "S15P31A305-2/3 공용 테스트셋 v2. 수정하면 version을 올리고 팀에 공유할 것. v1은 testset_v1.json.",
      "goal_rule": "goal_success=true는 대화에 보이는 학습자 발화(이전 턴+이번 발화)만으로 미션의 모든 항목이 이미 충족됐을 때만이다. NPC 발화나 보이지 않는 가정은 인정하지 않는다.",
      "cases": order}
(HERE / "testset.json").write_text(json.dumps(v2, ensure_ascii=False, indent=1), encoding="utf-8")
t = sum(c["expected_goal_success"] for c in order)
print(f"v2: {len(order)} cases, True {t}, False {len(order) - t}")
