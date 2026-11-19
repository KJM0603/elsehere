# 왜 3D 오픈월드인가 · 왜 웹인가 · AI 번역 시대에 왜 배우는가 — 근거 자료 (원문 검증판)

작성 2026-10-15, 검증 2026-10-15.
**모든 출처 원문은 `docs/sources/`에 있다.** 각 주장 아래에 원문 인용(따옴표 안은 토씨 하나 안 바꾼 원문), 위치(쪽 또는 절), 로컬 파일명, 검증 상태를 적었다.

검증 상태 표기
- ✅ **전문 확인**: PDF 전문을 받아 해당 쪽에서 문장을 확인함
- 🔶 **초록 확인**: 본문은 유료라 초록(출판사·Semantic Scholar API)만 확인함. 초록에 있는 수치만 인용
- ⚠️ **2차 보도**: 원 조사 보고서는 못 받았고 보도 기사에서만 확인함
- ❌ **미확인**: 확인 못 함. 발표에 쓰지 말 것

이전 판(10/15 오전)과 달라진 점: 원문에서 확인 안 된 수치는 지우거나 ❌로 바꿨다. 바뀐 것은 맨 아래 "정정 목록"에 모았다.

---

## 0. 출처 파일 목록 (`docs/sources/`)

| 파일 | 출처 | 형태 |
|---|---|---|
| dixon2022_dgbll_meta.pdf | Dixon, Dixon & Jordan 2022, *LLT* 26(1) | 전문 PDF 25쪽 |
| ryan2006_motivational_pull.pdf | Ryan, Rigby & Przybylski 2006, *Motivation and Emotion* | 전문 PDF 17쪽 |
| reinders_wattana2014_llt_wtc.pdf | Reinders & Wattana 2014, *LLT* 18(2) | 전문 PDF 23쪽 |
| reinders_wattana2015_recall_affect.pdf | Reinders & Wattana 2015, *ReCALL* 27(1) | 전문 PDF 21쪽 |
| legault2019_vr_vocab.pdf | Legault et al. 2019, *Languages* 4(1):13 | 전문 PDF 32쪽 |
| makransky2021_CAMIL.pdf | Makransky & Petersen 2021, *Educ Psychol Rev* 33 | 전문 PDF 22쪽 |
| lan2020_vr_fl_learning.pdf | Lan 2020, *LLT* 24(1) | 전문 PDF 15쪽 |
| peterson2010_secondlife_recall.pdf | Peterson 2010, *ReCALL* 22(3) | 전문 PDF 20쪽 (교토대 리포지토리) |
| peterson2012_cambridge_abstract.html, peterson2010_cambridge_abstract.html | Peterson 2012/2010 Cambridge Core 페이지 | 초록 |
| hou_min2025_dialogue_call_meta.pdf | Hou & Min 2025, *ReCALL* | 전문 PDF 17쪽 |
| hellmich_vinall2023_llt.pdf | Hellmich & Vinall 2023, *LLT* 27(1) | 전문 PDF 27쪽 |
| murre2021_godden_baddeley_replication.html | Murre 2021, *R. Soc. Open Sci.* (PMC8568063) | 전문 HTML |
| ayedoun2019_ijaied_abstract.html, s2_10_1007_s40593-018-0171-6.json | Ayedoun, Hayashi & Seta 2019, *IJAIED* 29(1) | 초록 + 서론 일부 |
| wang2024_system_xjtlu.html, s2_10_1016_j_system_2024_103533.json | Wang, Zou, Du & Wang 2024, *System* 127:103533 | 초록(XJTLU 리포지토리) |
| york2021_recall_abstract.html, s2_10_1017_S0958344020000154.json | York et al. 2021, *ReCALL* 33(1) | 초록 |
| s2_10_1109_ACCESS_2021_3068858.json | Peixoto et al. 2021, *IEEE Access* 9 | 초록 |
| todoele_bryfonski_abstract.html, s2_bryfonski.json | Bryfonski & McKay 2019, *LTR* 23(5) | 초록 |
| s2_10_1080_23311983_2025_2491183.json | Klimova 2025, *Cogent Arts & Humanities* 12(1) | 초록 |
| s2_10_1007_s10639-022-11194-2.json | Klimova et al. 2023, *Educ Inf Technol* 28 | 초록 |
| duolingo_8k_2026q2.htm, duolingo_8k_2026q1.htm, duolingo_8k_2025q3.htm, duolingo_10q_2026q2.htm | Duolingo SEC 공시(주주서한 8-K, 10-Q) | 원문 HTML |
| itiger_duolingo.html | Tiger Brokers 2분기 프리뷰 분석 | 2차 분석 |
| google_interstitial_2015.html | Google Search Central 블로그 2015-07 | 원문 |
| dzone_app_abandon.html | DZone (Localytics 2016 인용) | 2차 |
| web3dsurvey_webgl.html, web3dsurvey_webgpu.html | web3dsurvey.com | 원문(일부 JS 렌더링) |
| enara_pc_ownership.html | e-나라지표 "가구 인터넷 보급률·컴퓨터 보유율" | 원문 |
| newsseoul_media2024.html, kdi_media2023.html, newsis_media2024_smartphone.html | 방통위 2024 방송매체 이용행태조사 보도 | 2차 보도 |
| moe_2024_sagyoyuk_press.pdf | 교육부 보도자료 "2024년 초중고 사교육비 조사 결과" (2025-03-14) | 원문 PDF 51쪽 |
| khan_sagyoyuk2024.html, seoul_sagyoyuk2024.html, newsis_sagyoyuk2024.html | 사교육비 보도 | 2차 보도 |
| kukinews_toeic2021.html, hankyung_toeic2020.html | 한국TOEIC위원회 직장인 설문 보도 | 2차 보도 |
| koreatimes_wage.html, korea_univ_wage_premium.html | 최형재·김진영 영어 임금 프리미엄 연구 | 보도 + 국문 초록 |
| kqed_abby_walker.html | KQED 팟캐스트 대본 | 원문 |
| hrportugal_bc_survey.html, edupedu_bc_survey.html | British Council+RIDIL 교사 설문 보도 | 2차 보도 |
| duolingo_language_report2024.html | Duolingo 2024 Language Report 블로그 | 원문 |
| storyboard18_duolingo_india.html | Duolingo 인도 설문 보도 | 2차 보도 |
| meticulous_market.html, webull_researchandmarkets.html | 시장 규모 리서치 | 리서치사 페이지/보도 |
| statista_vr_penetration.html | Statista 차트 기사 2023-02-28 | 원문 |
| techinsights_vr.html | TechInsights | 원문 |
| duolingo_videocall_press.html, duolingo_videocall_research.html | Duolingo 보도자료(Nasdaq) · 자체 연구 블로그 | 원문 |
| cinevva_unity66.html | Cinevva 뉴스 (Unity 6.6) | 2차 보도 |
| yasuoka_itu.html | Yasuoka Jensen & Bjørn 2011 (ITU 리포지토리) | 초록 |
| arxiv_mt_trust.html | arXiv 2205.06920 | 전문 HTML |

---

## 요약 (발표용)

**Q1. 왜 3D 오픈월드 게임인가.** 외국어 말하기의 병목은 "입을 떼는 것"(의사소통 의지, WTC)이다. 디지털 게임 기반 언어학습은 메타분석(26편)에서 d=0.50(집단 간)~0.95(집단 내)의 효과가 있었고, **오락용으로 만든 게임이 교육용 게임보다 효과가 컸다**(✅). 게임이 사람을 붙드는 이유는 자율성·유능감·관계성이고(✅), 오픈월드는 자율성을 구조적으로 준다. 장면 안에서 배운 단어는 단어쌍 암기보다 정확도가 높았고 특히 성과가 낮은 학습자에게 이득이 집중됐다(✅). 사람 모양 아바타 챗봇은 텍스트 챗봇·교실보다 WTC를 높이고 말하기 불안을 낮췄다. 단, 성적은 차이가 없었다(🔶).

**Q2. 왜 웹인가.** VR 헤드셋 사용자 침투율은 세계 1.3%(✅), 브라우저 WebGL 지원률은 98%(✅). 구글 실험에서 앱 설치 유도 화면 방문의 69%가 이탈했고 화면을 없애자 모바일 웹 활성 사용자가 17% 늘었다(✅). 한국은 가구 컴퓨터 보유 77.2%(✅), 스마트폰 이용률 93.7%(⚠️)라 PC·모바일을 둘 다 덮어야 하고 웹은 한 코드로 된다. 헤드셋 없는 데스크톱 3D 가상세계(Second Life)에서 높은 참여·자율성이 보고됐다(✅).

**Q3. AI 번역이 있는데 왜 배우는가.** Duolingo 일일 활성 사용자는 2025년 2분기 4,770만 → 2026년 2분기 5,870만(+23%), 사용자 유지율 84%로 사상 최고(✅ SEC 공시). 한국 초중고 사교육비는 2024년 29.2조 원(+7.7%), 1인당 월 47.4만 원(+9.3%), 과목 중 영어가 1위이고 전년 대비 10.4% 늘었다(✅ 교육부). 번역기를 쓰는 학생의 61.6%가 계속 배우고 싶다고 답했고 번역기는 "문화적 뉘앙스와 맥락"을 못 전한다고 했다(🔶). 118개국 교사 1,348명 설문에서 약 60%가 "AI 번역이 학습을 불필요하게 만든다"에 동의하지 않았다(⚠️). 한국 직장인은 영어 능력 중 말하기를 가장 큰 약점(73.2%)으로 꼽는다(⚠️). Duolingo 자체 조사에서 한국인의 1/3은 "사람과 연결되려고" 영어를 배운다(✅).

---

## Q1. 왜 캐릭터가 돌아다니는 3D 오픈월드 게임이어야 하는가

### 1-1. 게임 기반 언어학습의 효과 (메타분석) — ✅ 전문 확인

**Dixon, D. H., Dixon, T., & Jordan, E. (2022). Second language (L2) gains through digital game-based language learning (DGBLL): A meta-analysis. *Language Learning & Technology*, 26(1), 1–25. https://doi.org/10.64152/10125/73464** — `dixon2022_dgbll_meta.pdf`

- 효과크기 (p.1 초록): "Results indicate that DGBLL has had a small to medium positive effect (Cohen's dweighted = 0.50) for between-groups designs and a medium effect (dweighted = 0.95) for within-group designs."
- 오락용 > 교육용 (p.1 초록): "Games designed for entertainment were found to be more effective than those designed for L2 education, although there is some overlap in the 95% confidence intervals of the two groups."
- 같은 내용 결론 (p.17): "Games that were designed for entertainment were found to be generally more effective than those developed specifically for L2 education. Therefore, it seems that L2 educational games could benefit from inco[rporating…]"
- 포함 연구 수 (p.6): "The search yielded 98 studies. … leaving 26 eligible studies … The eligible studies had 29 samples using a within-group design and 21 using a between-groups design. The search process took place during January of 2020"
- 적용: "학습 앱에 게임 요소를 얹는 것"이 아니라 "게임을 먼저 만들고 학습을 안에 넣는" 쪽이 근거 있는 선택.

### 1-2. 게임이 의사소통 의지를 올린다 — ✅ 전문 확인

**Reinders, H., & Wattana, S. (2014). Can I say something? The effects of digital game play on willingness to communicate. *Language Learning & Technology*, 18(2), 101–123. https://doi.org/10.64152/10125/44372** — `reinders_wattana2014_llt_wtc.pdf`

- 설계 (p.1 초록): "Thirty Thai learners of English as a foreign language enrolled in a University language course completed six 90–minute lessons playing Ragnarok Online, a popular online role–playing game."
- 결과 (p.1 초록): "Results on the first set of questionnaires showed that students had low confidence, high anxiety, low perceived competence, and low WTC. The second set of results showed a marked and significant improvement, with participants feeling more confident, less anxious, more competent, and more willing to communicate."
- 한계: 사전·사후 설문, 대조군 없음, n=30.

### 1-3. 왜 "오픈월드"인가 — 자율성이 동기의 원천 — ✅ 전문 확인

**Ryan, R. M., Rigby, C. S., & Przybylski, A. (2006). The motivational pull of video games: A self-determination theory approach. *Motivation and Emotion*, 30(4), 344–360.** — `ryan2006_motivational_pull.pdf`

- (p.1 초록): "Studies 1–3 examine individuals playing 1, 2 and 4 games, respectively and show that perceived in-game autonomy and competence are associated with game enjoyment, preferences, and changes in well-being pre- to post-play. Competence and autonomy perceptions are also related to the intuitive nature of game controls, and the sense of presence or immersion in participants' game play experiences."
- (p.1 초록): "Results show that SDT's theorized needs for autonomy, competence, and relatedness independently predict enjoyment and future game play."
- 적용: 오픈월드는 "어디로 갈지, 누구에게 말을 걸지"를 플레이어가 고르게 해 자율성을 구조적으로 준다. 주의: 이 논문은 언어학습 논문이 아니라 게임 동기 일반 논문이다.

### 1-4. 헤드셋 없는 데스크톱 3D 가상세계에서의 언어학습 — ✅ 전문 확인 (2010) / 🔶 초록 (2012)

**Peterson, M. (2010). Learner participation patterns and strategy use in Second Life: an exploratory case study. *ReCALL*, 22(3), 273–292.** — `peterson2010_secondlife_recall.pdf`

- 설계 (p.1 초록): "an exploratory case study that investigates the synchronous interaction of intermediate level EFL learners in the 3D virtual world Second Life. The subjects took part in three seventy-minute chat sessions"
- 결과 (p.8): "Analysis of the transcripts revealed that the interaction in this session was highly learner-centered."
- 결론 (p.17): "The data collected in this research suggests that for this particular group of learners the context appeared to elicit a high degree of participation and autonomy."

**Peterson, M. (2012). EFL learner collaborative interaction in Second Life. *ReCALL*, 24(1), 20–39.** — `peterson2012_cambridge_abstract.html`

- (초록): "The findings suggest that Second Life provides an arena for learner centered social interaction that offers valuable opportunities for target language practice, and the development of autonomy."
- 적용: Second Life는 헤드셋 없는 데스크톱 3D다. Q2(웹)의 근거이기도 하다. 한계: 소규모 질적 사례 연구.

### 1-5. 장면(맥락) 안에서 배우면 더 남는다 — ✅ 전문 확인

**Legault, J., Zhao, J., Chi, Y.-A., Chen, W., Klippel, A., & Li, P. (2019). Immersive virtual reality as an effective tool for second language vocabulary learning. *Languages*, 4(1), 13. https://doi.org/10.3390/languages4010013** — `legault2019_vr_vocab.pdf`

- 설계 (p.1 초록): "learning of 60 Mandarin Chinese words across two learning sessions, with each participant learning 30 words in iVR and 30 words via word–word (WW) paired association."
- 결과 (p.1 초록): "accuracy on trials learned via iVR was significantly higher as compared to trials learned in the WW condition. … less successful learners show a significant benefit of iVR instruction as compared to WW, whereas successful learners do not show a significant benefit of either learning condition."
- 표본 (p.19): "less successful learners (n = 34; average accuracy across sessions <80%) and successful learners (n = 30; average accuracy across sessions >80%)" → 총 64명.
- 적용: 초·중급 성인이 우리 타깃. 주의: 이 연구는 **HMD 몰입형 VR**이고 우리는 데스크톱 3D다. "맥락 안 학습"의 근거로만 쓰고 "VR 수준 효과"를 주장하면 안 된다.

### 1-6. 몰입 학습의 심리 기제 — 존재감과 행위주체성 — ✅ 전문 확인

**Makransky, G., & Petersen, G. B. (2021). The Cognitive Affective Model of Immersive Learning (CAMIL): A theoretical research-based model of learning in immersive virtual reality. *Educational Psychology Review*, 33, 937–958. https://doi.org/10.1007/s10648-020-09586-2** — `makransky2021_CAMIL.pdf`

- (p.1 초록): "The CAMIL identifies presence and agency as the general psychological affordances of learning in IVR, and describes how immersion, control factors, and representational fidelity facilitate these affordances. The model describes six affective and cognitive factors that can lead to IVR-based learning outcomes including interest, motivation, self-efficacy, embodiment, cognitive load, and self-regulation."
- 적용: 우리 3D는 몰입(immersion)은 낮지만 "걸어가서 말을 건다"는 행위주체성(agency)과 제어(control factors)는 준다. 발표에서는 "몰입"이 아니라 "행위주체성"을 내세울 것.

### 1-7. 상황학습 관점 — ✅ 전문 확인

**Lan, Y.-J. (2020). Immersion, interaction, and experience-oriented learning: Bringing virtual reality into FL learning. *Language Learning & Technology*, 24(1), 1–15. http://hdl.handle.net/10125/44704** — `lan2020_vr_fl_learning.pdf`

- (p.1): "Given the importance of situated and contextual learning to FL learning, the specific features of VR of immersion and interaction are also of great interest to language educators."
- 성격: 실험 논문이 아니라 Emerging Technologies 칼럼(개관). 이론 틀 인용용.

### 1-8. 맥락의존기억 — ✅ 전문 확인 (보조 근거, 효과 작음)

**Murre, J. M. J. (2021). The Godden and Baddeley (1975) experiment on context-dependent memory on land and underwater: a replication. *Royal Society Open Science*, 8(11), 200724.** — `murre2021_godden_baddeley_replication.html`

- "Environmental context-dependent memory measured with free recall is now well established, although in many circumstances the effect is rather weak with an effect size (Cohen's d) of around 0.25"
- 복제 실패 (초록): "Contrary to the original study, we did not find that recall in the same context where the words had been learned was better than recall in the other context."
- 적용: "카페에서 배운 표현은 카페에서 더 잘 떠오른다"는 **방향성 근거로만**. 주 근거로 쓰지 말 것.

### 1-9. 체화 에이전트(얼굴 있는 NPC)가 말하기 의지를 높인다 — 🔶 초록 확인

**Ayedoun, E., Hayashi, Y., & Seta, K. (2019). Adding communicative and affective strategies to an embodied conversational agent to enhance second language learners' willingness to communicate. *International Journal of Artificial Intelligence in Education*, 29(1), 29–57. https://doi.org/10.1007/s40593-018-0171-6** — `s2_10_1007_s40593-018-0171-6.json`, `ayedoun2019_ijaied_abstract.html`

- (초록): "We examined learners' expected WTC after interacting with one of the following versions of the system: an agent featuring both CS and AB; an agent featuring only CS; and an agent featuring only AB. The results suggested that combining CS and AB empowers the conversational agent and leads to higher expected WTC among L2 learners. We also found that even the AB-only version of the system had the potential to enhance WTC to some extent."
- **정정**: 이전 판의 "유의하게 상승(highly significant)"은 초록에 없는 표현이다. 본문은 유료라 통계 유의성·표본 수는 미확인. "높은 기대 WTC"까지만 말할 것.
- 적용: NPC 대사의 되묻기·바꿔 말하기(CS)와 맞장구(AB)는 설계 요소로 넣을 근거.

**Wang, C., Zou, B., Du, Y., & Wang, Z. (2024). The impact of different conversational generative AI chatbots on EFL learners: An analysis of willingness to communicate, foreign language speaking anxiety, and self-perceived communicative competence. *System*, 127, 103533. https://doi.org/10.1016/j.system.2024.103533** — `wang2024_system_xjtlu.html`

- 설계 (초록): "Three groups of Chinese undergraduate students were recruited: a control group (CG, N = 33) and two experimental groups (EG1, N = 33; EG2, N = 33). The CG interacted with the teacher and classmates during the speaking class. In contrast, EG1 interacted with a text- and voice-based conversational GenAI chatbot called Typebot, while EG2 engaged with a conversational GenAI chatbot that featured both text and voice interaction along with human-like avatars named D-ID Agent."
- 결과 (초록): "Quantitative analysis using multilevel modelling revealed that EG2 showed significant improvements in WTC and SPCC and a notable reduction in FLSA levels compared to CG. However, the pre- and post-speaking test results showed no significant differences in speaking performance across the groups."
- 질적 (초록): "highlighting the immersive learning experience and emotional support provided by the human-like avatars."
- 적용·주의: "얼굴 있는 상대"가 정서 지표(WTC·불안)를 개선한다는 직접 비교 증거. **성적 차이는 없었다.** 우리 KPI는 불안·의지를 1차, 성적은 장기 지표로.

### 1-10. AI와 대화하며 말하기 연습 자체의 효과 — ✅ 전문 확인

**Hou, Z., & Min, S. (2025). Dialogue-based computer-assisted language learning systems for second language speaking development: A three-level meta-analysis. *ReCALL*. https://doi.org/10.1017/S0958344025100268** — `hou_min2025_dialogue_call_meta.pdf`

- (p.1 초록): "we identified 16 studies encompassing 89 effect sizes. … Results indicated a moderate overall effect size (g = .61) of dialogue systems on L2 learners' speaking development. Notably, three moderators were found to have significant effects: type of system, system [meaning constraint, and system modality]"
- (p.6): "The estimated average effect was g = .61 (95% CI [0.34, 0.89]), indicating a significant medium effect of dialogue systems on L2 speaking development."

### 1-11. 과제 기반(주문·결제·길 묻기) 설계 — 🔶 초록 확인

**Bryfonski, L., & McKay, T. H. (2019). TBLT implementation and evaluation: A meta-analysis. *Language Teaching Research*, 23(5), 603–632. https://doi.org/10.1177/1362168817744389** — `todoele_bryfonski_abstract.html`, `s2_bryfonski.json`

- (초록): "Findings based on a sample of 52 studies revealed an overall positive and strong effect (d = 0.93) for TBLT implementation on a variety of learning outcomes."
- ❌ 이전 판의 "재분석 g=0.61(Xuan et al. 2025)"은 원문 접근 실패(403)로 미확인. 발표에 쓰지 말 것. 다만 d=0.93은 상한으로 보는 것이 안전하다.

### 1-12. 업계 신호 — ✅ 원문 확인 (회사 자료)

- Duolingo 보도자료 2025-01-16 (`duolingo_videocall_press.html`, Nasdaq 게재): "Video Call is Duolingo's most advanced offering to prepare learners for real-world conversations. The AI-powered tool allows Duolingo Max subscribers to engage in spontaneous, realistic conversations with Lily" / CEO: "This is our most advanced conversation practice feature ever"
- Duolingo 자체 연구 블로그 2026-03-30, Kittredge & Jiang (`duolingo_videocall_research.html`): "comparing learners who used Video Call at least twice a day with those who stuck to regular lessons. After a month, learners who practiced with Lily improved more on a standardized speaking test than those who didn't use Video Call."
- 주의: 회사 자체 연구다. 표본·통계는 블로그에 없다.

### 반론 (먼저 꺼낼 것)

**York, J., Shibata, K., Tokutake, H., & Nakayama, H. (2021). Effect of SCMC on foreign language anxiety and learning experience: A comparison of voice, video, and VR-based oral interaction. *ReCALL*, 33(1), 49–70. https://doi.org/10.1017/S0958344020000154** — 🔶 `york2021_recall_abstract.html`
- (초록): "Using a counterbalanced 3 by 3 factorial design, 30 undergraduate Japanese university students … Results suggest that although all three modes were successful in reducing learner FLA, no statistically significant differences were found between mean scores. However, the results of the learner perceptions questionnaire suggested that VR was the easiest environment to communicate in, was the most fun, and the most effective environment for language learning."
- 결론: "3D라서 불안이 더 준다"고 주장하면 안 된다. 주장은 "계속 하게 만들고(동기·자율성) 맥락을 준다"로.

**Peixoto, B., Pinto, R., Melo, M., Cabral, L., & Bessa, M. (2021). Immersive virtual reality for foreign language education: A PRISMA systematic review. *IEEE Access*, 9, 48952–48962. https://doi.org/10.1109/ACCESS.2021.3068858** — 🔶 `s2_10_1109_ACCESS_2021_3068858.json`
- (초록): "the relation between immersive Virtual Reality and foreign language learning is quite positive, particularly when compared with conventional pedagogical practices. Not only that, the connection between immersive Virtual Reality and the user's motivation and satisfaction is also quite positive. Lastly, limitations such as the low sample of studies and gaps in the literature are addressed"
- 연구 수가 적다는 것을 저자들이 명시.

기타: Wang 2024는 성적 차이 없음. 맥락의존기억은 d≈0.25. 상호작용 가설(Long)·출력 가설(Swain)·정의적 여과(Krashen)는 교과서적 이론이라 별도 원문은 안 붙였다.

---

## Q2. 왜 웹서비스인가

### 2-1. VR은 보급이 안 됐다 — ✅ 원문 확인

- Statista 차트 기사, Martin Armstrong, 2023-02-28 (`statista_vr_penetration.html`): "With an estimated global user penetration rate of 1.3 percent in 2023, VR headset owners are still a seriously small consumer group." / "Compare that to video games, with a penetration rate of 45 percent"
- TechInsights (`techinsights_vr.html`): "2023 saw just over 13M VR headsets ship."
- ❌ 이전 판의 "한국 1인당 0.010대"는 Statista 유료 페이지라 수치가 가려져(****) 미확인. 삭제.

### 2-2. 브라우저는 3D를 거의 어디서나 돌린다 — ✅ (WebGL) / ❌ (WebGPU)

- web3dsurvey.com WebGL 페이지 (`web3dsurvey_webgl.html`, 2026-10-15 수집): "98.09% overall support 3.47% may run with reduced performance. WebGL Platform Support … Android 99.2% Chromium OS 99.95% iOS 97.92% Linux 89.27% Mac OS 97.62% Windows 99.02% … Chrome/Chromium 98.13%"
- WebGPU 80%는 페이지가 JS로 그려져 저장본에 수치가 없다. ❌ 미확인. 발표에서는 WebGL 98%만 말할 것.
- Unity 6.6 WebGPU 정식 지원 (`cinevva_unity66.html`, 2026-09-01): "Unity 6.6, WebGPU의 실험 단계를 끝냈지만 기본값은 꺼진 채" — ⚠️ 2차 보도. Unity 공식 릴리스 노트로 확인 필요.
- 주의: web3dsurvey는 자사 스크립트를 심은 사이트 방문자 표본이라 전체 브라우저 모집단과 다를 수 있다.

### 2-3. 설치는 그 자체가 이탈 지점이다 — ✅ 원문 확인 (단, 2015~2016년 자료)

- Google Search Central 블로그 2015-07 (`google_interstitial_2015.html`): "9% of the visits to our interstitial page resulted in the 'Get App' button being pressed. … 69% of the visits abandoned our page. These users neither went to the app store nor continued to our mobile website." / 제거 후: "1-day active users on our mobile website increased by 17%. G+ iOS native app installs were mostly unaffected (-2%)."
- DZone, Localytics 2016 인용 (`dzone_app_abandon.html`): "23% launch an app only once — a slight improvement over 20% in 2014" — ⚠️ 2차.
- ❌ 이전 판의 "설치의 30% 이상 삭제(AppsFlyer)"는 원문(VentureBeat) 접근 실패(429)로 미확인. 삭제.
- 한계: Google 사례는 2015년 특정 제품. "방향"으로만.

### 2-4. 한국은 PC와 스마트폰 양쪽을 덮어야 한다 — ✅ / ⚠️

- e-나라지표, 출처 『인터넷이용실태조사』 (`enara_pc_ownership.html`): "가구 인터넷 보급률 : 2024년 7월 기준 전체 가구의 82.5%(전년 동일)가 가구 내에서 유선 방식으로 인터넷 접속이 가능한 것으로 조사됨 ㅇ 가구 컴퓨터 보유율 : 2024 7월 기준 전체 가구의 77.2(전년대비 0.9%p 감소)가 가구 내에 데스크탑 컴퓨터, 노트북, 태블릿 PC 등의 컴퓨터를 보유" ✅
- 방통위 「2024 방송매체 이용행태조사」(2024-12-30 발표, 5,645가구 8,316명 방문면접) 보도:
  - 뉴시스 2024-12-30 (`newsis_media2024_smartphone.html`) 제목: "스마트폰 이용율 93.7%…TV 보유율은 줄어" ⚠️
  - 뉴스서울 (`newsseoul_media2024.html`): "주 5일 이상 스마트폰 이용비율은 92.2%로 전년(91.4%) 대비 증가했다." ⚠️
  - **정정**: 이전 판의 "스마트폰 보유율 94.8%(2023)"는 어느 저장본에도 없다. 삭제하고 "이용률 93.7%"로 바꿈. 보유율 원수치는 방통위 보고서 원문(kcc.go.kr, mediastat.or.kr)에서 확인할 것.
- 적용: 기획안의 "3주 PC웹 + 4주차 모바일"은 반응형 한 벌로 가능.

### 2-5. 헤드셋 없는 가상세계로도 효과가 보고됐다
- 1-4 Peterson 2010/2012 (데스크톱 Second Life) ✅, 1-9 Wang 2024 (평면 화면 아바타) 🔶.

### 반론과 한계 (우리 실측)
- 브라우저 3D는 CPU를 먹는다. 10/14 실측에서 3D 탭이 CPU를 점유해 Kokoro TTS 한 문장이 0.6초→6.8초로 느려졌다(프로젝트 메모). → 로우폴리·소규모 마을, 무거운 추론은 서버.
- 모바일 브라우저의 마이크 권한·백그라운드 제약은 네이티브보다 불리 → 4주차에 검증.

---

## Q3. AI·번역으로 소통하면 되는데 왜 배우는가

### 3-1. 수요는 늘고 있다 — ✅ SEC 공시 원문

**Duolingo 주주서한 (8-K 첨부)**
- 2025년 3분기 (`duolingo_8k_2025q3.htm`): DAU "50.5M"
- 2026년 1분기 (`duolingo_8k_2026q1.htm`): "Daily Active Users 46.6M 56.5M 21% YoY Paid Subscribers 10.3M 12.5M at period end 21% YoY"
- 2026년 2분기 (`duolingo_8k_2026q2.htm`): "Daily Active Users 47.7M 58.7M 23% YoY Paid Subscribers 10.9M 12.7M at period end 17% YoY Financial Metrics Q2 2025 Q2 2026 Revenue $252.3M $298.5M 18% YoY" / "Daily Active Users (DAUs) grew 23% over last year, a step up from Q1 and ahead of our expectations." / "our CURR is at an all-time high of 84%, up by about 1% from last year." / MAU: "MAUs were 128.3 million and 140.6 million the three months ended June 30, 2025 and 2026, respectively, representing 10% year-over-year growth."
- 10-Q 2026 Q2 (`duolingo_10q_2026q2.htm`): "We had approximately 58.7 million and 47.7 million DAUs for the three months ended June 30, 2026 and 2025, respectively, representing an increase of 23% from the prior year period"
- 한계 (같은 8-K): "Streak Revival was a one-time event in June" — 2분기 성장 일부는 일회성 캠페인. 
- AI 대체 해지 (`itiger_duolingo.html`, Tiger Brokers 프리뷰): "AI substitution triggered unsubscriptions mainly from users who had been on the platform for more than 2 years" — ⚠️ 2차 분석.
- ❌ 이전 판의 "2025년 연간 DAU 5천만 돌파·예약매출 10억 달러"는 4분기 공시 원문을 못 받아 미확인. 대신 2025년 3분기 50.5M(✅)로 대체.

**시장 규모** — ⚠️ 유료 리서치사 수치
- Meticulous Research, 2026-03 (`meticulous_market.html`): "The global online language learning market was valued at USD 15.8 billion in 2025. This market is expected to reach USD 50.6 billion by 2036 from USD 17.7 billion in 2026, at a CAGR of 11.1%"
- ResearchAndMarkets (Webull 보도, `webull_researchandmarkets.html`): "By 2024, the online language learning market reached a value of USD 13.90 billion. With a projected compound annual growth rate (CAGR) of 19.53%, the sector is expected to achieve USD 16.62 billion by 2025 and surpass USD 57.95 billion by 2032."
- 범위가 제각각이니 "2025년 약 150~170억 달러"로만.

### 3-2. 한국은 영어에 더 쓰고 있다 — ✅ 교육부 원문

**교육부·통계청 보도자료 「2024년 초중고 사교육비 조사 결과」(2025-03-14)** — `moe_2024_sagyoyuk_press.pdf`
- 총액·참여율 (p.6): "사교육 참여율은 80.0%(1.5%p 증가), 주당 참여시간은 7.6시간(0.3시간 증가)" / "학생수 변화: ('23) 521만명 → ('24) 513만명(8만명, 1.5% 감소)"; 총액 29.2조원(+7.7%)은 p.5 요약 그림과 경향신문 사설(`khan_sagyoyuk2024.html`: "총액은 29조2000억원으로, 1년 전(27조1000억원)보다 7.7% 급증했다")에서 확인.
- 1인당 (p.10 표): "2023년 43.4 … 2024년 47.4 … 증감률 9.3" (전체학생 월평균, 만원)
- **과목별 영어 1위** (p.7): "(전체학생) 영어 14만 1천원, 수학 13만 4천원, 국어 4만 2천원, 사회‧과학 2만원 순 - 전년대비 영어(10.4%), 국어(10.0%), 수학(10.0%), 사회･과학(5.4%) 증가 ○ (참여학생) 영어 26만 4천원, 수학 24만 9천원"
- 영유아 (서울신문 2025-03-13, `seoul_sagyoyuk2024.html`): "영어가 41만 4000원으로 가장 높았다." / 경향 사설: "월평균 154만원을 영어유치원에 쓰는" ⚠️ 2차

**직장인 설문 — 한국TOEIC위원회** ⚠️ 2차 보도, 시험기관 조사, n=250
- 쿠키뉴스 2021-03-30 (`kukinews_toeic2021.html`): "직장인 250명을 대상으로 지난 1월28일부터 3월3일까지 온라인 설문조사" / "응답자의 약 81%가 긍정적으로 평가했다" / "'승진 시 긍정적 영향'이라는 답변이 67.2%로 가장 많았다" / "스스로 부족하다고 느끼는 영어 능력(중복 응답)으로는 말하기 능력(73.2%)이 가장 많았고" / "'TOEIC, TOEIC Speaking 등의 공인 영어 시험 준비(71.2%)' … '비즈니스 영어 회화 인강/학원 강의 수강(18.8%)'"
- 한경 2020-02 (`hankyung_toeic2020.html`): "가장 부족하다고 생각하는 것은 '말하기 능력(65.6%)'" / 스트레스 1위 "'회의, 전화, 이메일 작성 등 실무에서 영어 커뮤니케이션이 필요할 때'라는 응답이 31%"
- 적용: "말하기가 약한데 시험 공부만 한다"는 간극이 시장.

**영어 임금 프리미엄** ⚠️ 보도 + 국문 초록
- Korea Times 2009-02-06 (`koreatimes_wage.html`), 최형재(고려대)·김진영(건국대) 연구 보도: "workers who have jobs that use English or who speak English well by their own estimation receive about 30 percent more in wages than those who do not if all other conditions are similar." / 동시에 "proficiency is not the decisive factor in wages."
- 고려대 리포지토리 국문 초록 (`korea_univ_wage_premium.html`): "영어 실력을 갖춘 사람들은 그렇지 못한 사람들에 비해 학력이나 연령을 통제하더라도 상당히 높은 임금을 받고 있지만 영어 점수가 높은 사람의 임금이 높은 현상은 관측되지 않았으며, 수능 백분위 점수를 통제할 경우에…"
- 주의: 2007년 노동패널 자료. "영어 배우면 30% 더 번다"로 말하면 안 된다.

### 3-3. 번역기는 "정보 접근"을 대체하지 "관계 맺는 대화"를 대체하지 못한다

**Klimova, B. (2025). Use of machine translation in foreign language education. *Cogent Arts & Humanities*, 12(1), 2491183. https://doi.org/10.1080/23311983.2025.2491183** — 🔶 `s2_10_1080_23311983_2025_2491183.json`
- (초록): "A questionnaire-based survey was conducted among 106 students, with 99 valid responses … Google Translate (GT) is the most popular MT tool, followed by DeepL and ChatGPT … Despite concerns regarding overreliance on MT, 61.6% of respondents felt motivated to continue learning foreign languages, though 38.4% reported a decline in motivation. A significant challenge identified was the inability of MT tools to accurately convey cultural nuances and context"

**Klimova, B., Pikhart, M., Delorme Benites, A., Lehr, C., & Sanchez-Stockhammer, C. (2023). Neural machine translation in foreign language teaching and learning: a systematic review. *Education and Information Technologies*, 28, 663–682. https://doi.org/10.1007/s10639-022-11194-2** — 🔶
- (초록): "NMT is an efficient tool for developing both productive (speaking and writing) and receptive (reading and listening) language skills … NMT tools are especially suitable for advanced learners of L2, whose higher proficiency level enables them to critically reflect on the output of NMT texts more than beginners or lower-intermediate learners."
- 적용: 번역기를 잘 쓰려면 오히려 실력이 필요하다는 것이 체계적 문헌고찰의 결론.

**Hellmich, E. A., & Vinall, K. (2023). Student use and instructor beliefs: Machine translation in language education. *Language Learning & Technology*, 27(1), 1–27. https://doi.org/10.64152/10125/73525** — ✅ `hellmich_vinall2023_llt.pdf`
- (p.1 초록): "a computer-tracking study of how 49 second semester-level language learners (French, Spanish) use MT and a qualitative survey of 165 US-based second language educators' beliefs about MT. Findings highlight important areas of alignment (e.g., MT input at word level) and divergence"
- **정정**: 이전 판의 "LLT 최우수 논문상", "번역기 리터러시로 가야 한다"는 이 PDF 본문에서 확인한 문장이 아니라 검색 요약이었다. 발표에서는 초록 내용까지만.

**British Council + RIDIL(Old Dominion Univ.) 교사 설문, 2024-03-13 발표** — ⚠️ 2차 보도 (영국문화원 독일 페이지는 접속 불가)
- HR Portugal 2024-03-13 (`hrportugal_bc_survey.html`): "recolhe respostas de 1348 professores de inglês de 118 países e regiões de todo o mundo" / "Cerca de 60% dos professores de inglês discordam que a inteligência artificial (IA) e tradução automática … acabem por tornar desnecessária a aprendizagem de línguas estrangeiras" / "70% dos professores de inglês concorda que os alunos devem ser capazes de escrever em inglês sem a ajuda destas ferramentas" / "51% dos inquiridos expressa cepticismo em relação à capacidade de a IA ensinar inglês sem um professor em 2035"
- Edupedu(루마니아) 2024-03-13 (`edupedu_bc_survey.html`): "60% dintre profesorii de limba engleză respondenți nu cred că inteligența artificială și traducerea automată vor face … ca studiul limbilor străine să devină inutil" / "1348 de profesori de limba engleză din 118 de țări și regiuni"
- **정정**: 이전 판에서 "70%"를 "2025년 별도 조사"로 썼는데 같은 2024년 조사다. 응답자가 교사(이해관계자)라는 한계.

**Duolingo 2024 Language Report** — ✅ `duolingo_language_report2024.html` (회사 자체 이용자 데이터)
- "Despite this massive evolution, one thing has remained unchanged: People are still learning languages to connect with each other and with new opportunities."
- **한국 직접 언급**: "One notable outlier is South Korea: A third of Koreans study English to connect with people, and education ranks second (23%). Connecting with people is also the most common reason people in the U.S. study English (35%)."
- 인도 YouGov 설문 보도 (`storyboard18_duolingo_india.html`): "language learning is driven by career growth (55%), travel and cultural exploration (45%), global social interactions (42%), and entertainment (40%)" ⚠️
- 적용: 한국 영어 학습자의 1위 동기가 "사람과 연결"이라는 점이 우리 "대화형" 설계와 맞는다.

### 3-4. 말은 정보만 나르지 않는다 — ✅ 대본 원문 (단, 사회언어학자 의견)

**KQED 팟캐스트, Abby Walker(Virginia Tech 사회언어학자) 대담** — `kqed_abby_walker.html`
- 노력의 신호: "…is you're signaling that you are trying, right? You are signaling that you are putting in some effort, that you don't expect them to just understand you, and that you're putting in some effort to be understood."
- 도구의 한계: "A recent survey found that about half of people who've used some kind of translation app, chat bot, or wearable find it clunky." — 설문 출처는 대본에 없음 ⚠️
- 인지 이점 (본인도 조심스럽게): "There is some evidence for regular bilinguals … that they have better executive function than monolingual speakers." — 논쟁 중인 주제. 발표 근거로 쓰지 말 것.

**Yasuoka Jensen, M., & Bjørn, P. (2011). Machine Translation Effect on Communication: What Makes It Difficult to Communicate through Machine Translation? (ITU 리포지토리)** — 🔶 `yasuoka_itu.html`
- (초록): "Different from our expectation that quality of machine translation results determines communication process largely, our data indicates communication relies more on a dynamic process where participants establish common ground than on reproducibility and grammatical accuracy."

**arXiv 2205.06920, "Beyond General Purpose Machine Translation: The Need for Context-specific Empirical Research to Design for Appropriate User Trust"** — ✅ `arxiv_mt_trust.html`
- "MT models can still produce translations that are imperfect or even wrong, causing frustrations or harm to individuals when people over-rely on the outputs (Yamashita and Ishida 2006; Yamashita et al. 2009a). For instance, in 2017, the MT system embedded in Facebook translated a post from a Palestinian man saying 'good morning' in Arabic to 'attack them,' and the poster was arrested"
- 주의: Yamashita & Ishida 2006 원문은 못 받았다. 이 논문이 인용한 것만 확인.
- ❌ 이전 판의 "실시간 번역 1.5초 지연이 대화 리듬을 깬다"(업체 블로그)는 저장본에서 문장을 못 찾아 삭제.

### 반론과 한계
- Klimova 2025: 38.4%는 번역기로 동기가 떨어졌다고 답했다. "수요가 영원하다"가 아니라 "말하기·관계 영역의 수요는 남는다"로 좁혀 말할 것.
- 영어 임금 프리미엄은 능력을 통제하면 줄어든다(고려대 초록).
- 이중언어 인지 이점은 논쟁 중.
- Duolingo 성장은 회사 공시이지 학습 수요의 직접 증거는 아니다(무료 사용자 포함, 일회성 캠페인 영향).

---

## 정정 목록 (이전 판 → 이번 판)

| 항목 | 이전 판 | 이번 판 | 이유 |
|---|---|---|---|
| Ayedoun 2019 | "WTC가 유의하게 상승", "맞장구 하나만 넣어도 효과" | "더 높은 기대 WTC", "AB만으로도 어느 정도 가능성" | 초록 원문 표현으로 교체. 유의성은 본문 미확인 |
| TBLT 재분석 | Xuan et al. 2025 g=0.61 | ❌ 삭제 | 원문 403 |
| 한국 VR 보유 | 1인당 0.010대 | ❌ 삭제 | Statista 유료, 수치 가려짐 |
| WebGL | 97.7% | 98.09% | 수집 시점 실측값 |
| WebGPU | 80.6% | ❌ 미확인 | JS 렌더링, 저장본에 없음 |
| 앱 삭제율 | 설치의 30% 이상 삭제(AppsFlyer) | ❌ 삭제 | VentureBeat 429 |
| 스마트폰 | 보유율 94.8%(2023) | 이용률 93.7%(2024, 뉴시스 제목) | 94.8%는 어느 저장본에도 없음 |
| 사교육비 1인당 | 47.4만원 +9.3% (출처 없음) | 교육부 보도자료 p.10 확인 ✅ | |
| 영어 사교육비 | 영유아만 언급 | 초중고 과목 1위 14.1만원 +10.4% (p.7) 추가 | |
| Duolingo 2025 연간 | DAU 5천만 돌파·예약매출 10억 달러 | ❌ 삭제, 2025 Q3 50.5M으로 대체 | Q4 공시 원문 미확보 |
| British Council 70% | "2025년 조사" | 같은 2024년 조사 | hrportugal 원문 |
| Hellmich & Vinall | 최우수 논문상, "번역기 리터러시" | 초록 내용만 | PDF 본문에서 확인 안 한 표현 |
| 실시간 번역 지연 1.5초 | 업체 블로그 인용 | ❌ 삭제 | 저장본에서 문장 못 찾음 |
| Legault 표본 | 언급 없음 | n=34+30=64 (p.19) | |
| Duolingo 한국 | 없음 | "한국인 1/3은 사람과 연결되려고 영어 학습" 추가 | 원문 확인 |
