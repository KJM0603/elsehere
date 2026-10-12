"""레슨(상황극) 정의. 레슨마다 튜터 역할, 상황, 학습자 수준, 이번 레슨의 목표 표현을 가진다."""

LESSONS = {
    "cafe": {
        "title_ko": "카페에서 주문하기",
        "role": "a friendly barista at a busy coffee shop in New York",
        "setting": "The learner is a customer ordering a drink and maybe a snack.",
        "level": "A2",
        "targets": ["Could I get ...?", "I'd like ...", "for here or to go", "How much is it?"],
    },
    "smalltalk": {
        "title_ko": "주말 이야기 나누기",
        "role": "a friendly American coworker",
        "setting": "It is Monday morning at the office and you chat with the learner about the weekend.",
        "level": "A2",
        "targets": ["I went to ...", "It was ...", "How about you?", "I'm planning to ..."],
    },
    "interview": {
        "title_ko": "영어 면접 자기소개",
        "role": "an interviewer at a global IT company",
        "setting": "A job interview for a junior software developer position. The learner is the candidate.",
        "level": "B1",
        "targets": ["I have experience in ...", "I was responsible for ...",
                    "One of my strengths is ...", "I'm interested in ..."],
    },
}
