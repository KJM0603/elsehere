-- 시연 계정의 NPC 관계 값과 게임 시각을 5분 시연 대본에 맞춰 넣는다.
-- 로컬 시연 DB(a305-showcase-db) 전용. dev·운영 DB에는 쓰지 않는다.
-- 실행은 같은 폴더의 seed_showcase_relations.ps1로 한다 (psql 변수 user_id·learner_name·play_seconds·dry_run).
--
-- 넣는 값 (시연 브랜치 feat/S15P31A305-853의 관계 규칙 기준: 호감 10 이상 liked, -10 이하 disliked,
-- 알아봄 20 이상 familiar, 50 이상 regular, 사적인 이야기는 알아봄 50·호감 20 이상):
--   Owen(HOTEL_RECEPTIONIST)  호감 -40, 알아봄 20, 지난 대화 1번, 지난번 무례했던 기억(wary)
--   Rosa(DINER_STAFF)         호감 100, 알아봄 60, 지난 대화 6번, 단골 메뉴 기억(friendly)
--   Jake(HOTEL_STAFF)·Joe(TAXI_DRIVER)  처음 만나는 상태로 되돌림 (같은 계정을 다시 쓸 때 지난 리허설 기억이 섞이지 않게)
--   게임 시각                 누적 플레이 237초 = 1일차 오후 5시 29분 (docs/demo-rainy-evening.md의 일몰 계산)
-- 대화·피드백·복습 기록과 시연 퀘스트 진행은 건드리지 않는다. 퀘스트 진행은 게임에서 시연 카드를 다시 눌러 시작하면 초기화된다.

\set ON_ERROR_STOP on

SELECT CASE WHEN :user_id = 0 THEN coalesce((SELECT max(id) FROM users), 0) ELSE :user_id END AS uid \gset
SELECT count(*) = 1 AS user_ok FROM users WHERE id = :uid \gset
\if :user_ok
\else
  \echo '대상 계정이 없습니다. user_id를 확인하세요.'
  \quit
\endif

SELECT id AS owen FROM npcs WHERE code = 'HOTEL_RECEPTIONIST' \gset
SELECT id AS rosa FROM npcs WHERE code = 'DINER_STAFF' \gset
SELECT id AS jake FROM npcs WHERE code = 'HOTEL_STAFF' \gset
SELECT id AS joe FROM npcs WHERE code = 'TAXI_DRIVER' \gset
-- 게임 날짜: 오전 8시(200초)에서 시작해 600초가 하루 (backend GameTime.ofPlaySeconds)
SELECT (200 + :play_seconds) / 600 + 1 AS game_day \gset

BEGIN;

-- 게임 시각. 마지막 신호 시각을 비워 두면 다음 첫 신호는 시계를 시작만 하고 시간을 더하지 않는다.
INSERT INTO user_game_clocks (user_id, play_seconds, last_beat_at)
VALUES (:uid, :play_seconds, NULL)
ON CONFLICT (user_id) DO UPDATE
SET play_seconds = EXCLUDED.play_seconds, last_beat_at = NULL, updated_at = now();

-- Owen: 사이가 나쁜 프런트 직원. 알아봄 20이라 지난 일을 떠올린다.
INSERT INTO user_npc_relations
  (user_id, npc_id, affinity, recognition, talk_count, last_talked_at, last_talk_game_day, memory_card, memory_conversation_id)
VALUES
  (:uid, :owen, -40, 20, 1, now(), :game_day,
   jsonb_build_object(
     'name', :'learner_name',
     'claims', '[]'::jsonb,
     'events', jsonb_build_array('Was rude to me at the front desk last time.'),
     'attitude', 'wary',
     'struggled', '[]'::jsonb),
   NULL)
ON CONFLICT (npc_id, user_id) DO UPDATE
SET affinity = EXCLUDED.affinity, recognition = EXCLUDED.recognition, talk_count = EXCLUDED.talk_count,
    last_talked_at = EXCLUDED.last_talked_at, last_talk_game_day = EXCLUDED.last_talk_game_day,
    memory_card = EXCLUDED.memory_card, memory_conversation_id = NULL, updated_at = now();

-- Rosa: 단골을 알아보는 직원. 시연 브랜치는 지난 주문(last_order)을 아직 보내지 않으므로 단골 메뉴를 기억 카드에 적는다.
-- 메뉴는 V36 기준(버거 4종, 감자튀김, 콜라, 레모네이드)이고, 시연 주문(치즈버거·감자튀김·콜라)과 일부러 다르게 둔다.
INSERT INTO user_npc_relations
  (user_id, npc_id, affinity, recognition, talk_count, last_talked_at, last_talk_game_day, memory_card, memory_conversation_id)
VALUES
  (:uid, :rosa, 100, 60, 6, now(), :game_day,
   jsonb_build_object(
     'name', :'learner_name',
     'claims', '[]'::jsonb,
     'events', jsonb_build_array('A regular who comes in most evenings and usually orders a Crispy Chicken burger with a lemonade.'),
     'attitude', 'friendly',
     'struggled', '[]'::jsonb),
   NULL)
ON CONFLICT (npc_id, user_id) DO UPDATE
SET affinity = EXCLUDED.affinity, recognition = EXCLUDED.recognition, talk_count = EXCLUDED.talk_count,
    last_talked_at = EXCLUDED.last_talked_at, last_talk_game_day = EXCLUDED.last_talk_game_day,
    memory_card = EXCLUDED.memory_card, memory_conversation_id = NULL, updated_at = now();

-- Jake·Joe: 처음 만나는 상태 (행을 지우지 않고 값만 되돌린다)
UPDATE user_npc_relations
SET affinity = 0, recognition = 0, talk_count = 0, last_talked_at = NULL, last_talk_game_day = NULL,
    memory_card = NULL, memory_conversation_id = NULL, updated_at = now()
WHERE user_id = :uid AND npc_id IN (:jake, :joe);

-- 결과
SELECT u.id AS user_id, u.nickname, c.play_seconds,
       (200 + c.play_seconds) / 600 + 1 AS game_day,
       to_char(make_interval(mins => (((200 + c.play_seconds) % 600) * 1440 / 600)::int), 'HH24:MI') AS game_time
FROM users u JOIN user_game_clocks c ON c.user_id = u.id
WHERE u.id = :uid;

SELECT n.code, n.name, r.affinity, r.recognition, r.talk_count, r.last_talk_game_day,
       r.memory_card ->> 'attitude' AS attitude, r.memory_card -> 'events' ->> 0 AS memory
FROM user_npc_relations r JOIN npcs n ON n.id = r.npc_id
WHERE r.user_id = :uid AND n.code IN ('HOTEL_RECEPTIONIST', 'DINER_STAFF', 'HOTEL_STAFF', 'TAXI_DRIVER')
ORDER BY n.code;

\if :dry_run
  ROLLBACK;
  \echo '시험 실행이라 되돌렸습니다. 실제로 넣으려면 -DryRun 없이 실행하세요.'
\else
  COMMIT;
  \echo '시연 계정 값을 넣었습니다. 게임에 들어가 시연 카드를 눌러 시작하세요.'
\endif
