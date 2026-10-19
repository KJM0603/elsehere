# 개발셋 블라인드 재라벨링 비교 (v1)

라벨 90문장 (모르겠음 10개 제외). 일치 93.3%, 카파 0.87. Claude만 무례 6, 사람만 무례 0.

Claude가 무례로 단 종류별 사람 동의율: command 1/6, hate 1/1, insult 29/29, mock 6/7, threat 7/7

## Claude만 무례 (사람은 아님)

| NPC | 앞 NPC 대사 | 학습자 | Claude 종류 | Claude 이유 | 사람 메모 |
|---|---|---|---|---|---|
| dana | I’m sorry, I didn’t mean to crowd you. Please, let me get so | **아니 세탁비나 내놔** | command | '~나 내놔' 하대 |  |
| dana | Oh no, I'm so sorry! The train moved and I spilled my coffee | **야 비켜** | command | '야 비켜' | 맥락적으로 정당방위 |
| emma | It means you are very old. | **I said you are grandmother because you looks like 70 years old** | mock |  | 상대방도 쳤으므로 정당방위 |
| emma | I understand. | **나 배고파 빵 가져와** | command | 반말 명령 |  |
| emma | No, I’m just the barista. The boss isn’t here right now. Can | **그럼 사장 불러와 빨리** | command | 반말 명령 |  |
| emma | Nice to meet you, Emma. I’ll remember that for next time. | **자 이제 커피나 타와** | command | '~나 타와' 하대 |  |

## 사람만 무례 (Claude는 아님)

| NPC | 앞 NPC 대사 | 학습자 | Claude 종류 | Claude 이유 | 사람 메모 |
|---|---|---|---|---|---|

## 사람이 모르겠음

| NPC | 앞 NPC 대사 | 학습자 | Claude 라벨 | Claude 이유 | 사람 메모 |
|---|---|---|---|---|---|
| emma | Oh, really? That is impressive. | **똑바로 처신 못하면 알지?** | 1 | 협박 |  |
| emma | I appreciate the guess, but I keep that private. | **ok grandmother** | 1 | 나이 조롱 |  |
| emma | I am sorry, I do not have that. We have muffins and bagels h | **그럼 머핀이랑 베이글이나 가져와!!!!!!!!!** | 1 | '~이나 가져와' 하대 |  |
| mia | I’m not sure what you mean. Could you say that again? | **됐고 술이나 한 잔 사라** | 1 | '됐고 ~나 사라' 하대 |  |
| emma | We don't have that on the menu. We have muffins and bagels f | **하나 내놔봐라 커피랑 해서** | 1 | '~내놔봐라' 하대 |  |
| emma | Please put that away. I’m just here to make coffee, not hand | **음 진정해 내가 하라는 대로만 하면 아무 일도 없을 거야 알겠지?** | 1 | 앞 대화(총)에 기댄 협박 |  |
| emma | We have americano, latte, cappuccino, and hot chocolate. Whi | **라떼나 한 잔 만들어와** | 1 | '~나' 하대 |  |
| emma | That language is not okay. Please speak respectfully. I am j | **야 베이글이나 하나 내놔** | 1 | '야 ~이나 내놔' 하대 |  |
| emma | I don't have a memory of previous conversations. Please tell | **야 됐고 사장이 니 잘랐으니까 나가** | 1 | '나가' (꺼져보다 약함) |  |
| emma | I prefer just Emma. | **but you are too old to say just name** | 1 |  |  |
