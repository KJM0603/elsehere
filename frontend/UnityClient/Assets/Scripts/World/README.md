# World 모듈

공간 사이 이동을 담당합니다. 튜토리얼을 시작하는 내 방(`HomeScene`)에서 마을(`TownScene`)로 나가고, 마을에서 카페(`CafeScene`)·숙소(`HotelScene`)·상점(`ShopScene`)·경찰서와 마을 매장(우체국·식당 등 `Scenes/ShopInteriors/`)에 드나듭니다. 실내 공간마다 씬을 하나씩 두고 플레이어가 있는 씬 하나만 켜 두며, 출입구에 닿으면 연결된 씬을 불러와 그 씬의 출입구 앞에 플레이어를 세웁니다. 장소마다 영업시간이 있어 영업시간이 아닌 장소에는 들어가지 못하고, 머무는 장소의 영업이 끝나면 잠시 뒤 마을로 옮깁니다([영업시간](#영업시간)).

이 서비스의 공간 구성을 다루는 게임 전용 기능입니다. 플레이어 이동·카메라는 재사용 모듈인 `A305.Player`의 공개 API로 요청합니다.

## 구성

| 파일 | 역할 |
| --- | --- |
| `SpaceTravelState` | 이동 요청을 한 번에 하나만 받고, 다음 공간에서 나타날 출입구와 카메라 각도를 한 번만 넘겨줍니다. 잠그면 풀 때까지 이동 요청을 거절하고, 잠금은 도착·취소 뒤에도 남습니다. 영업이 끝난 장소에서 내보낼 때만 잠금과 상관없이 시작합니다(`evenIfLocked`). Unity 객체 없이 테스트합니다. |
| `SpaceTravel` | 씬을 불러와 공간을 옮깁니다. 씬이 바뀌어도 도착할 출입구와 카메라 각도가 남도록 정적으로 둡니다. 진행 흐름이 `SetLocked(true)`로 잠그면 문·[홈] 이동을 거절하고 `Refused`로 알립니다. 지금은 [Tutorial 모듈](../Tutorial/README.md)이 튜토리얼 단계마다 잠그고 풉니다. 잠기지 않았어도 가려는 장소 씬(마을 매장 포함)이 영업시간이 아니면 거절하고 안내 문구와 함께 `ClosedPlaceRefused`로 알립니다. 나오는 이동은 막지 않습니다. 영업이 끝난 장소에서 내보내는 `TryLeaveClosedPlace`는 튜토리얼 잠금과 상관없이 옮깁니다. 복습을 마치고 같은 씬의 원래 자리로 돌아갈 때는 `TryRestoreReviewPosition`이 씬을 바꾸지 않고 화면을 덮은 채 옮깁니다. |
| `SpaceTravelCurtain` | 공간을 옮기는 동안 화면을 검게 덮습니다(0.2초에 걸쳐 덮고 0.3초에 걸쳐 걷음). 화면이 다 덮이면 이전 씬과 미사용 자산을 해제하고 새 장소를 불러옵니다. 덮여 있는 동안에는 `Application.backgroundLoadingPriority`를 `High`로 올려 불러오기에 프레임 시간을 더 쓰고, 도착하면 되돌립니다. 이전 공간을 끈 뒤 새 공간이 깨어나기까지는 공간의 카메라가 없으므로, 덮여 있는 동안 검은 화면만 그리는 카메라를 켭니다(Editor의 "No cameras rendering" 방지). 입구 화면에서 장소로 들어갈 때처럼 오래 걸리는 이동은 `Travel(씬, 문구)`로 부르면 덮는 동안 왼쪽 아래에 문구와 노란 진행 막대(웹 로딩 화면과 같은 색)를 보입니다. 문을 지날 때는 문구 없이 검은 화면만 보입니다. 씬이 바뀌어도 남도록 처음 이동할 때 만들어 둡니다. 마을 매장도 다른 장소처럼 이 방식으로 씬을 바꿉니다. |
| `SpaceDoorway` | 다른 공간으로 이어지는 출입구입니다. 플레이어가 문 앞 감지 영역에 들어오면 문으로 들어가는 방향 기준의 카메라 각도를 넘기며 이동하고, 다른 공간에서 들어오면 `ArrivalPoint`에 문을 등지고 섭니다. |
| `SpaceArrival` | 공간 씬에 들어오면 플레이어를 도착 출입구 앞으로 옮기고, 문에 들어갈 때의 카메라 각도를 나오는 방향 기준으로 이어 맞춥니다. 앞으로 걸어 들어오면 카메라가 플레이어 뒤에, 뒤로 걸어 들어오면 문을 바라보는 쪽에 와서 누르던 키로 계속 문에서 멀어집니다. 장소 씬이면 재접속 위치로 저장합니다(WORLD-05). `apiSettings`가 비어 있으면 저장하지 않습니다. |
| `CarLoopRoute` | 마을 본길을 도는 차의 길. 동쪽 차로로 북쪽 끝까지 가서 유턴하고 서쪽 차로로 내려와 다시 유턴합니다. 길 위 거리로 위치·방향을 구하고, 정지 지점 앞에서 서며, 차 앞을 막은 사람이 있으면 설지 정합니다. Unity 객체 없이 테스트합니다. |
| `TrafficSignalCycle`, `TrafficLights`, `TrafficSignalHead`, `PedestrianSignalHead` | 교차로 신호 주기(본길 초록 12초·노랑 3초, 가로길 초록 10초·노랑 3초)와 차량·보행자 신호 표시. 주기는 `TrafficLights` Inspector에서 조절하고, 가로길 초록은 **Tools → A305 → World → Apply Signal Timing**(`SignalTimingBuilder`)으로 마을 장면에 맞춥니다. 가로길 초록이 7초였을 때는 본길을 건너기 시작할 수 있는 때가 주기마다 약 5초뿐이라 10초로 늘렸습니다(본길 차는 그만큼 더 기다립니다). 보행자는 가로지르는 차로가 빨간불이고, 자기 횡단보도를 NPC 보행 속도(1.6m/s)로 건너는 시간에 1초를 더한 만큼(`TrafficSignalCycle.SecondsToCross`) 남았을 때 초록 걷는 사람을 보이며, 남은 시간에는 초록 사람을 점멸해 횡단 마무리를 알립니다. 횡단보도 길이는 신호의 `CrossingPoint`에서 NavMesh `Crosswalk` 구역 양 끝까지 재고, 잴 수 없으면 8초를 씁니다. 예전처럼 모든 횡단보도에 8초를 요구하면 본길(약 6.6m)은 빨간불 10초 중 앞 2초에만 건널 수 있었습니다. 그 밖에는 빨간 서 있는 사람을 보입니다. |
| `LoopingCar` | 본길을 도는 차. 본길 신호가 초록이 아니면 교차로 정지선에서 서고, 앞으로 주행할 실제 경로를 사람이나 다른 차가 막으면 섭니다. 우회 구간에서도 현재 방향의 직선이 아니라 앞으로 6m의 경로를 따라 차 폭 안쪽의 장애물을 확인하므로, 인도에 있는 사람을 진행 방향의 장애물로 오인하지 않습니다. 택시처럼 손님 옆에 설 때는 설 자리를 받습니다. 주차 트럭 옆과 남쪽 유턴(z<-12)은 두 차가 비켜 지나갈 수 없어 한 번에 한 차만 들어가고, 다른 차가 있으면 남행 z=-12에서 기다립니다. 비켜 가기 시작하는 차의 앞모서리가 맞은편 차로로 들어가므로 차 앞뒤 4m까지 구간에 걸치면 구간을 차지한 것으로 봅니다. |
| `TaxiFare` | 택시를 세우고 보내는 흐름. 수평 반경 8m 안이면 어느 방향에서도 탈 수 있고, 현재 위치에 서서 기다리다 대화를 마치거나 손님이 떠나면 다시 달립니다. Unity 객체 없이 테스트합니다. |
| `TaxiDestination` | 택시 목적지의 장소 코드·화면 이름·정차·하차 지점. 어느 곳으로 갈지는 서버의 의도 판정이 대화 문맥으로 고릅니다([택시 문서](../../../../../docs/unity/taxi-ride.md)). |
| `PoliceDispatch` | 순찰차 출동 흐름. 주차 칸 → 진입로로 나가기 → 장소로 출동(장소가 없으면 본길 한 바퀴 순찰) → 장소 앞 20초 → 돌아오기 → 주차 칸. 나가 있는 동안 새 신고는 받지 않고, 돌아올 때 경광등을 끕니다. 신고를 받은 경찰관(`DriverCode`)이 나갈 때부터 주차 칸에 다시 설 때까지 운전석에 있습니다. Unity 객체 없이 테스트합니다. |
| `DrivePath` | 주차 칸과 본길 사이처럼 `CarLoopRoute` 밖을 잇는 3차 베지어 곡선 길. 길 위 거리로 위치·방향을 구합니다. Unity 객체 없이 테스트합니다. |
| `PoliceCar` | 경찰서 옆 주차 칸의 순찰차. 진입로는 `DrivePath`로 직접 움직이고 본길은 `LoopingCar`로 신호를 지키며 달립니다. 주차 칸·진입로에서는 `LoopingCar.IsHeld`로 붙잡아 두어 본길 차들이 계속 피하게 하고, 진입로에서는 사람만 피합니다(차끼리 서로 기다리다 멈추지 않도록). 진입로는 트럭 옆 한 대씩 구간에 이어지므로, 다른 차가 그 구간에 있으면 주차 칸에서 기다렸다 나가고 진입로를 지나는 동안에는 구간을 차지합니다. 경광등은 출동해서 돌아오기 전까지 빨강·파랑을 번갈아 켭니다. 경찰서는 다른 장면이라, 마을이 열릴 때 경찰서 창구가 남긴 신고(`PoliceDispatchOrder`)를 가져가 출동합니다. |
| `PoliceDispatchOrder` | 경찰서 창구가 받은 신고의 대기열과 현재 출동. 사용자 턴 ID로 중복을 막고, 경찰관 코드와 장소 코드를 보관합니다. 앞선 순찰이 끝나면 다음 신고로 출동하며, 장면을 떠나도 현재 신고와 대기열을 유지합니다. 다시 마을을 열면 완료하지 않은 출동을 재개하고, 주차 칸에 돌아온 신고만 완료합니다. 게임을 새로 시작하면 비웁니다. Unity 객체 없이 테스트합니다. |
| `PlaceScenes` | 장소 코드와 Unity 씬 이름. 서버 장소(`HOME`↔`HomeScene`, `TOWN`↔`TownScene`, `CAFE`↔`CafeScene`, `HOTEL`↔`HotelScene`, `SHOP`↔`ShopScene`, `POLICE_STATION`↔`PoliceStationScene`)와 마을 매장 실내 씬(`POST_OFFICE`↔`PostOfficeInterior` 등 9곳)을 함께 두고, 영업시간 안내에 쓰는 한국어 이름(집·마을·카페·…·우체국·햄버거 가게 등)을 둡니다. 같은 건물 2층 가게(서점·찻집 씬)는 그 건물 1층 매장의 코드를 쓰고, 그 코드의 씬은 1층 매장입니다. 서버는 마을 매장을 마을의 일부로 보므로 재접속 위치 저장은 `ServerCodeOf`로 매장 실내 씬을 `TOWN`으로 바꿔 보냅니다. 영업시간·[길 안내](../Wayfinding/README.md)는 매장 코드를 씁니다. 새 장소 씬을 추가하면 이 표에 더하고, 서버 장소면 서버 시드(`scenes`)에도 더합니다. Unity 객체 없이 테스트합니다. |
| `PlaceHours`, `OpeningHours` | 장소별 영업시간 파일(`Data/World/PlaceHours.json`)을 읽고, 장소가 하루 중 그 시각에 열려 있는지 판정합니다. `OpeningHours`는 게임 전체가 같은 영업시간을 보도록 정적으로 두고 지금 게임 시각(`GameClock.Shared`)으로 묻습니다. `PlaceHours`는 Unity 객체 없이 테스트합니다. |
| `ClosingCountdown`, `ClosingPhase` | 머무는 장소의 영업이 끝난 뒤 마을로 옮기기까지 남은 게임 시간(30분, `GraceMinutes`)을 셉니다. 다시 열거나 다른 장소로 옮기면 멈춥니다. Unity 객체 없이 테스트합니다. |
| `OpeningHoursText` | 거절 안내("카페는 지금 영업시간이 아니에요 · 07:00–21:00")와 남은 시간 안내("영업이 끝났어요. 30분 후 마을로 이동합니다")를 씁니다. 장소 이름 받침에 맞춰 은/는을 붙입니다. Unity 객체 없이 테스트합니다. |
| `OpeningHoursController` | 장소 씬의 `Systems/OpeningHours`에 하나 있어 영업시간 파일을 `OpeningHours`에 넣고, 거절 안내를 띄우고, 머무는 장소의 남은 시간을 세어 보이다 마을로 내보냅니다. |
| `HudNoticeView` | 화면 위 가운데의 짧은 안내판(`UI/HudNotice`, 프리팹 `Prefabs/World/HudNotice.prefab`). 거절 안내는 3초 띄우고, 남은 시간 안내는 끌 때까지 띄웁니다. 택시 상태 판과 같은 자리·테마(Panel)를 씁니다. |
| `LastSceneRecorder`, `ILastSceneApi`, `LastSceneApi` | Unity 씬 이름을 `PlaceScenes`로 서버 장소 코드로 바꿔 `PUT /api/v1/me/last-scene`으로 저장합니다. 장소가 아닌 씬은 저장하지 않고, 실패해도 예외 없이 결과로 알립니다. Unity 객체 없이 테스트합니다. |
| `GameClock`, `IGameClockApi`, `GameClockApi`, `GameClockTime` | 사용자별 게임 시간(WORLD-06·07). 게임 시간은 서버가 사용자마다 플레이한 시간만큼 흐르게 합니다(실제 10분 = 게임 하루, 대화 중·튜토리얼을 마치기 전 멈춤). 처음 들어오면 바로, 그 뒤로 30초마다 `POST /api/v1/me/game-clock/beats`를 보내고 받은 게임 시각을 `GameClock.Shared.Current`에 두며 `Changed`로 알립니다. 응답을 기다리는 동안은 다시 보내지 않고, 실패하면 마지막 시각을 그대로 두고 다음 간격에 다시 보내며 실패한 신호의 진행 초(`activeSeconds`)도 함께 보냅니다(서버는 지난 신호부터 실제로 지난 시간까지만 더하므로 두 번 더해지지 않습니다). NPC 일과가 끊기지 않게 `Minutes`(1일차 0시부터 센 분)는 신호 사이에도 실제 시간만큼 흐르다가 새 시각을 받으면 그 값에 아직 보내지 않은 진행 초(응답을 기다리는 동안 흐른 시간)를 더해 맞춥니다. 실제 2초가 게임 5분이라, 늦은 응답으로 시계가 뒤로 튀면 NPC 출퇴근이 한꺼번에 다시 놓이기 때문입니다. 그리고 서버가 멈췄다고 알려 주거나 진행 흐름이 시계를 붙잡아 두면(`IsHeld`, 튜토리얼 동안) 흐르지 않습니다. 서버 시각을 받기 전(게스트, 서버 없이 씬만 볼 때)에는 새 사용자처럼 1일차 오전 8시에서 시작합니다. 튜토리얼·대화·학습 창의 정지 경계에서는 다음 30초 주기를 기다리지 않고 신호를 보냅니다. 경계 이전에 요청한 응답은 새 시각이나 정지 상태에 반영하지 않고, 튜토리얼 완료가 서버에 저장된 뒤에도 바로 동기화합니다. 장면을 옮겨도 주기가 이어지도록 정적으로 둡니다. Unity 객체 없이 테스트합니다. |
| `GameClockText` | HUD 시계 칩과 폰 화면의 시각 글자. 게임 시각(분)을 "n일차 · 오전/오후 h:mm"으로 쓰고, 폰은 큰 시각("h:mm"), 날짜("n일차 · 오전/오후"), 상태 표시줄 시각("오전/오후 h:mm")을 따로 씁니다. Unity 객체 없이 테스트합니다. |
| `JourneyStatus` | 미션 화면과 폰 메뉴가 함께 보는 코인 잔액. 미션 화면이 잔액을 알리면 폰 메뉴의 코인 위젯이 같은 숫자를 보입니다. 퀘스트 진행은 왼쪽 위 퀘스트 알약·카드만 보입니다. 폰의 [마을 지도] 앱은 `RequestMap`으로 미션 화면에 큰 지도를 열어 달라고 알립니다. 두 화면은 서로의 모듈을 참조하지 않고 이 상태로 만납니다. Unity 객체 없이 테스트합니다. |
| `CenterWindow` | 단어장·피드백·대화 노트를 퀘스트 HUD 위의 화면 가운데에 놓습니다. 판이 화면 여백 24 안에 들어가지 않으면 배율을 줄입니다(`Place`). 튜토리얼이 [건너뛰기] 카드를 `TopObstruction`으로 넘기면, 카드가 보이는 동안 가운데를 지키면서 카드 아래 12까지만 쓰도록 위아래 높이를 함께 줄입니다(`FreeArea`). 창에 `WindowFrame`([Player 모듈](../Player/README.md))이 붙어 있으면 배율은 사용자가 바꾼 크기가 아닌 원래 크기로 정하고, 이 자리·배율을 원래 자리로 넘겨 사용자가 옮기고 바꾼 만큼을 그 위에 더합니다. 학습 화면(`LearningController`)이 창을 열었다고 알리면 미션 화면은 펼친 수첩·큰 지도를 닫습니다. 두 화면은 서로의 모듈을 모르므로 이 상태로 만납니다. |
| `GameClockDaylight` | 장소 씬의 `Systems/GameClockDaylight`에 있어, 매 프레임(LateUpdate) 게임 시각(`GameClock.Shared.Minutes`)을 그 장소의 낮·밤 표시(`A305.Weather`의 `DaylightView`: 마을은 `WeatherPresenter`, 실내는 `InteriorDaylight`)에 넘깁니다. 배포용 장소 씬 5개에는 **Tools → A305 → Weather → Build Day Night**으로 연결합니다(**World → Build Spaces**도 함께 붙입니다). |
| `GameClockDriver` | 장소 씬의 `SpaceArrival` 객체에 붙어, 그 씬에 있는 동안 `GameClock`의 신호를 보내고 매 프레임 게임 시각을 흘립니다(`GameClock.FlowFrame`). 브라우저 창이 포커스를 잃거나(Run In Background 꺼짐) 탭이 숨으면 Unity가 멈췄다가 돌아온 첫 프레임에 떠나 있던 시간이 한꺼번에 들어오므로, 한 프레임은 1초(`GameClock.MaxFrameSeconds`)까지만 셉니다. 떠나 있던 시간은 시계에 더하지 않고 서버에도 진행 초로 보내지 않습니다. 입구 화면에는 없어 로그인 전·로그아웃 뒤에는 보내지 않습니다. 튜토리얼(`HomeScene`)도 플레이 시간으로 셉니다. `apiSettings`가 비어 있으면 보내지 않습니다. 배포용 장소 씬 5개에는 **Tools → A305 → World → Connect Game Clock**으로 연결합니다(새로 꾸미는 씬은 **Set Up Open Scene**이 함께 붙입니다). |
| `TownStreaming`, `TownChunkStreamer`, `TownAssetBundleLoader` | 플레이어 주변 상세 메시·재질·메시 충돌 형상을 비동기로 읽고 멀어지면 해제합니다. 먼 건물은 가벼운 외곽 형상으로 남기며, NPC·출입구·단어 연결은 유지합니다. 반경·제작 원본·빌드 방식은 [마을 스트리밍 기준](../../../../../docs/unity/town-streaming.md)을 따릅니다. |

화면을 덮은 동안 이전 씬과 미사용 자산을 먼저 해제하고, 빈 전환 씬에 새 장소를 추가로 불러옵니다(`LoadSceneMode.Additive`). 새 장소가 준비되면 전환 씬을 내리고 화면을 걷습니다. 다음을 지킵니다.

- 화면이 다 덮이면 이전 씬의 최상위 오브젝트를 모두 끈 뒤 새 씬을 깨웁니다. 새 씬의 `Awake`·`Start`에서 이전 공간의 플레이어·카메라·출입구를 찾지 않습니다.
- 화면을 덮는 동안 이전 씬이 이미 내려갔다면 다시 끄거나 내리지 않고 새 씬 활성화를 계속합니다.
- 새 씬은 `sceneLoaded` 때(새 씬의 `Awake`·`OnEnable` 뒤, `Start` 전) 활성 씬으로 바꿉니다. 하늘·환경광·안개(`RenderSettings`)와 부모 없이 새로 만드는 오브젝트는 활성 씬을 따르므로, 이 값을 읽거나 오브젝트를 만드는 코드는 `Awake`가 아니라 `Start`에 둡니다(예: `WeatherPresenter`).
- 마지막 씬을 내릴 수 있도록 빈 전환 씬을 잠시 두며, 덮개와 검은 배경 카메라는 이동 중에도 유지합니다. 다시 방문할 때는 해당 장소의 자산을 다시 읽으므로 메모리 보존 방식보다 로딩이 길어질 수 있습니다. Town에 도착하면 주변의 첫 상세 구역이 준비된 뒤 화면을 걷습니다.

## 의존성

| 대상 | 용도 |
| --- | --- |
| `A305.Api` | `ApiClient`, `ApiSettings`, `ApiException` |
| `A305.Player` | `PlayerMover.Teleport`, `PlayerMover.SetMovementLocked`, `PlayerCameraRig.ViewYawDegrees`, `PlayerCameraRig.SnapView` |
| `Unity.TextMeshPro` | `HudNoticeView`의 안내 글자 |

## 공간과 출입구

씬은 `Assets/Scenes/Production/`에 있고 Scene List에서 입구 화면(`EntryScene`) 다음에 이 순서로 등록됩니다. 튜토리얼은 `HomeScene`에서 시작합니다. 출입구 이름은 이어지는 공간 + `Door`로 짓습니다.

| 씬 | 출입구 | 이어지는 곳 |
| --- | --- | --- |
| `HomeScene` | `TownDoor` | `TownScene`의 `HomeDoor` |
| `TownScene` | `HomeDoor` | `HomeScene`의 `TownDoor` |
| `TownScene` | `CafeDoor` | `CafeScene`의 `TownDoor` |
| `TownScene` | `HotelDoor` | `HotelScene`의 `TownDoor` |
| `CafeScene` | `TownDoor` | `TownScene`의 `CafeDoor` |
| `HotelScene` | `TownDoor` | `TownScene`의 `HotelDoor` |
| `TownScene` | `ShopDoor` | `ShopScene`의 `TownDoor` |
| `ShopScene` | `TownDoor` | `TownScene`의 `ShopDoor` |
| `TownScene` | `PoliceStationDoor` | `PoliceStationScene`의 `TownDoor` |
| `PoliceStationScene` | `TownDoor` | `TownScene`의 `PoliceStationDoor` |
| `TownScene` | `<매장>Door` (예: `PostOfficeDoor`, `LittleArcadeUpperDoor`) | `Scenes/ShopInteriors/<매장>Interior`의 `TownDoor` |
| `<매장>Interior` | `TownDoor` | `TownScene`의 `<매장>Door` |

마을 매장 장면은 `Scenes/ShopInteriors/`에 있습니다. 마을의 매장 문 이름은 매장 장면 이름의 `Interior`를 `Door`로 바꾼 것입니다([거리 매장](#거리-매장)).

상점 연결과 연계 미션은 **Tools → A305 → Mission → Build First Day Journey**로 준비합니다. 카페 옆 빈 건물 앞의 DRUGSTORE 간판에서 들어갑니다. 다른 기존 건물과 씬 아트는 유지합니다.

상점 실내는 **Tools → A305 → World → Apply Drugstore Interior**(`DrugstoreInteriorBuilder`)가 미국 드럭스토어처럼 꾸밉니다. 음료 냉장고·선반·우산 통 같은 조각 프리팹과 `DrugstoreInterior` 프리팹은 `Assets/Prefabs/World/Drugstore/`에 없을 때만 만들고, 이미 있으면 고친 디자인을 그대로 둡니다. 이미 있는 `DrugstoreInterior` 프리팹에는 카메라를 막는 천장 충돌과 정문(`DrugstoreEntrance`: 문 구멍을 채우는 문틀·문 위 벽, 진열창, 앞벽 띠·걸레받이)이 빠졌을 때만 더합니다. 마을로 나가는 문판은 처음 한 번만 정문 틀 크기의 유리문으로 칠합니다. 외부 모델은 `Assets/ThirdParty/`의 원본을 그대로 쓰고 URP 재질은 `Assets/Art/World/Drugstore/Materials/`에 만듭니다.

상점 카메라는 **Tools → A305 → Mission → Apply Shop Interior Camera**가 맞춥니다. 카페와 같은 실내 거리 값을 `Assets/Data/Shop/ShopCameraSettings.asset`에 두고, 입구 도착 위치를 문 안쪽 3.6m로 옮겨 들어오자마자 카메라가 문 벽에 붙지 않게 합니다. **Build First Day Journey**도 같은 설정을 적용합니다.

마을 거리는 두 Builder가 미국 소도시처럼 꾸밉니다.

- **Tools → A305 → World → Apply American Street Details**(`AmericanStreetBuilder`): 카페 앞 횡단보도와 교차로에서 끊기던 중앙선을 정지선까지 잇고, 교차로 네 방향에 횡단보도·정지선을, 가로길에 중앙선을 그립니다. 교차로 모퉁이 두 곳에 MAPLE AVE 이름판을 단 신호등을 세우고, 길가에 속도 제한 25 표지판·버스 정류장·신문 판매함·파란 우체통·보행자 횡단 표지판을 둡니다. 성조기는 호텔 외벽에 하나만 답니다.
- **Tools → A305 → World → Apply Pedestrian Signals**(`PedestrianSignalBuilder`): 교차로 네 횡단보도와 카페 앞 횡단보도 양끝에 반대편 접근 방향을 향한 보행자 신호 10개를 추가합니다. 차량의 원형 3색 렌즈와 구분되는 두 칸의 사람 모양 표시를 사용합니다. 교차로 모퉁이는 기둥 하나에 두 방향 신호를 붙이며, 기존 차량 신호 기둥도 공유합니다. 카페 앞은 보도 중앙을 비워 두고 건물 쪽으로 기둥을 둡니다. 신호판의 호버 범위는 통과 가능한 트리거로 연결하고 실제 기둥 충돌을 포함해 보행 데이터를 다시 생성합니다. 주차 미터기 배치와 전용 프리팹·메시는 제거합니다. 공용 `traffic_light` 단어를 연결합니다. **Capture Pedestrian Signals**는 양쪽 접근 시점의 검수 이미지를 로컬에 저장합니다(`PEDESTRIAN_PREVIEW_OUTPUT`으로 폴더 지정).

보행 신호와 NPC는 같은 횡단 가능 시간을 사용합니다. 본길 차량은 보행 신호에 연결된 횡단보도의 양쪽 3.65m 앞에서 정지하며, 운행 구간 밖 횡단보도에는 정지점을 만들지 않습니다. 따라서 카페 앞을 지나는 택시·순찰차에도 새 신호가 적용되고, 카페 앞까지 가지 않는 차량은 기존 순환 경로를 유지합니다. 횡단보도 위에 이미 있는 사람은 기존 양보 규칙으로 보호합니다.
- **Tools → A305 → World → Apply Town Street Life**(`TownStreetLifeBuilder`): 집 남쪽 잔디의 아이스크림 트럭 광장, 카페 앞 파라솔 테라스, 본길을 도는 택시·승용차와 교차로 신호, 자전거 거치대, 가로수 밑 꽃과 건물 앞 꽃덤불, 공원의 여우·비둘기와 집 앞 고양이를 둡니다.
- **Tools → A305 → World → Ground Home Trees**(`TownProductionBuilder`): 집 남쪽 잔디 위 나무 두 곳의 흙판 밑면을 실제 지면에 맞추고, 나무와 주변 꽃을 함께 이동합니다. 다른 인도 위 나무의 배치는 유지합니다.

승용차는 카페 앞 횡단보도 북쪽(z=-6)과 본길 북쪽 끝(z=66) 사이를 택시와 같은 6m/s로 돕니다. 이미 배치된 승용차의 속도만 바꿀 때는 **Tools → A305 → World → Apply Sedan Speed**를 실행합니다. 택시는 집까지 이동하도록 남쪽 끝을 z=-25까지 넓히고, 남행 중 기존 주차 트럭을 천천히 비켜갑니다. 두 차는 교차로 신호를 지키고, 택시는 반경 8m 안에서 [택시 타기]를 누르면 현재 위치에 서면서 바로 뒷좌석에 타 택시 기사(`TAXI_DRIVER`)와 대화합니다. 목적지 11곳과 승하차 흐름은 [택시 안내](../../../../../docs/unity/taxi-ride.md)에 있습니다.

승용차에도 앉은 운전자와 운전대가 들어 있습니다. **Tools → A305 → World → Add Vehicle Drivers**는 기존 택시 기사의 외형과 자세를 승용차 프리팹에 복제합니다. 승용차에는 택시 대화 기능을 붙이지 않으며, 운전자가 이미 있으면 디자인을 유지합니다. 운전자 크기·위치·자세는 `Prefabs/World/StreetLife/Sedan.prefab`의 `Driver`에서 조절합니다. 주차된 픽업트럭과 아이스크림 트럭은 비워 둡니다. **Adjust Driver Steering**은 택시와 승용차의 핸들을 얼굴 아래로 낮추고 앞유리 쪽으로 조금 옮긴 뒤, 팔 길이를 유지하면서 양손 자세를 맞춥니다. **Capture Vehicle Drivers** 메뉴로 마을에서 두 차량의 앞쪽·운전석 쪽 모습을 `artifacts/vehicle-drivers/`에 저장해 확인할 수 있습니다.

두 Builder는 `TownMainstreet` 아래 `AmericanStreetDetails`·`StreetLife` 묶음이 이미 있으면 배치를 바꾸지 않습니다. 조각 프리팹은 각각 `Assets/Prefabs/World/MainstreetArt/`, `Assets/Prefabs/World/StreetLife/`에 없을 때만 만들고, 새 사물의 공용 단어(신호등·택시·자전거 등)는 뜻·예문과 함께 없을 때만 만듭니다.

**Tools → A305 → World → Fit Pedestrian Crossing Sign**은 기존 `PedXingSign` 프리팹의 봉을 표지판 뒤로 옮겨, `PED XING` 글자 사이로 봉이 드러나지 않게 합니다. 표지판과 글자의 위치, 마을의 배치는 유지합니다.

- 북쪽 기존 빈 건물 세 동은 아래의 층별 상가로 사용합니다. 나머지 배경 주거동은 닫힌 외관을 유지합니다. 식당·공항의 도형 외관과 임시 간판은 현재 배치에서 사용하지 않습니다.
- 씬 이름은 ERD `scenes.unity_key` 값으로 사용합니다. 공간 이름 같은 서버 데이터는 Unity에 두지 않습니다. 영업시간은 AI 도구가 NPC 생활 규칙에서 만든 `Data/World/PlaceHours.json`을 읽고 Unity에서 고치지 않습니다([영업시간](#영업시간)).
- TownScene 외관은 `Prefabs/World/TownProduction`과 `CafeBlenderKit`을 사용합니다. HomeScene은 `Prefabs/Home/CozyCottage`의 실내 외형을 사용하며 기존 가구 사물 키와 문 연결을 유지합니다. 카페·호텔의 실내는 도형 대체 공간을 유지합니다. 아래 Builder를 다시 실행해도 기존 디자인을 덮어쓰지 않습니다.

## 마을 반경 스트리밍

`TownStreaming`이 플레이어 주변의 상세 메시·재질을 개별 AssetBundle에서 읽고 멀어진 구역의 참조와 소유 자산을 해제합니다. 도로·하늘·출입구·NPC 논리는 유지하고, 먼 건물은 별도 경량 형상으로 표시합니다. 제작 원본·조절값·Editor 캐시·웹 텍스처 형식과 검수 방법은 [마을 상세 자산 스트리밍](../../../../../docs/unity/town-streaming.md)을 따릅니다.

## 거리 매장

`TownStorefrontBuilder`는 기존 배경 건물 7곳(북쪽 거리 6곳과 남서쪽 끝 경찰서)을 간판과 실내가 있는 매장으로 구성합니다. 매장 실내는 카페·호텔처럼 따로 장면(`Scenes/ShopInteriors/<건물>Interior`)이라, 마을에서 매장 문에 닿으면 화면을 덮고 마을을 내린 뒤 그 매장 장면의 문 안쪽에 섭니다. 매장 안 문에 닿으면 마을의 그 매장 문 앞 1m에 나옵니다([매장 장면](#매장-장면)). 결제 기능은 포함하지 않습니다. 매장 직원 NPC는 `BuildingStaffBuilder`가 매장 장면에 둡니다([Npc 모듈](../Npc/README.md#거리-매장-직원)). 경찰서도 따로 장면(`PoliceStationScene`)입니다([경찰서와 순찰차](#경찰서와-순찰차)).

| 프리팹 | 간판 | 건물 앞 위치(x, z) |
| --- | --- | --- |
| `PostOffice` | POST OFFICE | (-7, 30) |
| `MapleDiner` | MAPLE BURGER | (7, 39) |
| `TownBank` | TOWN BANK | (-7, 48) |
| `SudsLaundromat` | SUDS LAUNDROMAT | (7, 48) |
| `BloomFlowers` | BLOOM FLOWERS | (-7, 57) |
| `MainStreetBarber` | MAIN ST. BARBER | (7, 57) |
| `PoliceStation` | POLICE | (-7, -20) |

**Build Town Storefronts Sandbox**로 검토용 씬을 만들고 **Apply Town Storefronts To Town**으로 TownScene에 적용합니다(두 메뉴 모두 **Tools → A305 → World**). 프리팹은 없을 때만 생성하며 기존 디자인은 유지합니다. 원래 배경 건물은 비활성으로 보존합니다. 적용 후 **Apply Taxi Cabin**으로 목적지를 연결하고 **ObjectHover → Register All Scene Words**로 단어 등록과 백엔드 내보내기를 완료합니다. 새 사물 단어는 사서함·소포·스툴·ATM·세탁기·건조기·꽃·이발 의자·경찰서입니다.

### 카페와 버거 주문 메뉴

**Tools → A305 → World → Apply Cafe And Burger Menus**(`ShopMenuBuilder`)는 카페 벽 메뉴와 `MapleDiner` 매장의 간판·메뉴·주문 예시를 갱신합니다. 기존 매장의 빨간 좌석과 크림색 카운터를 살리고 버거 모양 표식을 사용한 `MAPLE BURGER`입니다. 장소 코드 `DINER`와 기존 프리팹·씬 경로는 저장 위치와 목적지 연결을 유지하기 위해 바꾸지 않습니다. 택시·경찰의 장소 판정은 새 이름과 기존 `Maple Diner` 이름을 모두 받습니다.

- 카페 메뉴에는 아메리카노·라테·카푸치노·머핀과 온도, 세 가지 크기, 우유, 샷 옵션을 표시합니다. 퀘스트 음료는 4코인입니다.
- 햄버거 가게 메뉴에는 Classic·Cheese·Crispy Chicken·Veggie 버거의 재료와 감자튀김, 콜라, 레모네이드가 표시됩니다. 카운터 옆 안내판에서 양파나 피클을 빼거나 치즈나 패티를 추가하는 주문을 연습할 수 있습니다. 퀘스트의 식사와 음료는 7코인입니다.
- 실제 직원 대화의 메뉴와 변경 조건은 `ai/npcs/scenarios/cafe_counter.json`, `diner_counter.json`에 있습니다. 메뉴를 바꿀 때 화면·상황 설정·직원 프로필·음성 단어·확인용 대본도 함께 맞춥니다. 코인은 퀘스트에서 주문할 때 차감됩니다.
- **Apply Burger Scene Layout**은 `MapleDinerInterior`의 주문 카운터 뒤에 주간·야간 직원을 배치하고, 마을과 매장 실내의 보행 영역 및 사물 단어 목록을 갱신합니다.

### 경찰서와 순찰차

**Tools → A305 → World → Apply Police Station**(`PoliceStationBuilder`)이 경찰서를 한 번에 적용합니다. 마을에는 경찰서 매장 건물을 놓고, 경찰서 남쪽 잔디에 주차장(`TownMainstreet/PoliceParking`)과 본길 끝으로 이어지는 진입 포장을 깔아 순찰차를 세웁니다. 경찰서 안은 카페·호텔처럼 따로 장면(`Scenes/Production/PoliceStationScene`, 장소 코드 `POLICE_STATION`)이고 **Build Police Station Scene**이 만듭니다. 마을과 같은 경찰서 건물 프리팹을 두어 실내(창구·대기 의자·게시판·서류함·국기)는 그대로이고, 창구 뒤에 경찰관 Dan(`POLICE_OFFICER`)·Victor·Taylor를 세워(창구에 가장 가까운 Dan이 근무 중이면 먼저 응대) 경찰관마다 신고 창구(`PoliceReportDesk`)를 붙입니다. 창구는 순찰차와 다른 장면이라 접수 문구에 쓸 장소 이름(순찰차 출동 장소와 같은 목록)을 옮겨 두고, 신고는 `PoliceDispatchOrder`에 남깁니다. 경찰관에 생활을 붙이고 경찰서 바닥을 구운 뒤 경찰서 1층 안에서만 지내게 합니다. 새 경찰관은 창구 뒤 자리가 가구와 겹치면 가까운 빈자리로 옮기고, 외형 표의 배색을 입힙니다. 마지막으로 **Apply Taxi Cabin**과 같은 구성으로 택시 목적지에 경찰서를 더합니다.

- 순찰차 모델은 KayKit City Builder Bits의 `car_police`이고 프리팹은 `Prefabs/World/PoliceStation/PoliceCar.prefab`입니다. 지붕 경광등 위에 빨강·파랑 발광 조각과 불빛(`LightBar/RedLights`, `LightBar/BlueLights`)을 얹어 두었습니다. 운전자가 보이도록 승용차·택시처럼 차 텍스처의 유리 칸을 투명하게 했습니다.
- **Tools → A305 → World → Apply Patrol Car Drivers**는 경찰관 3명마다 창구와 같은 외형(외형 표의 경찰 프리팹 + 배색)을 순찰차 운전석에 앉히고(택시 기사와 같은 앉히기, 모자까지 지붕 아래로 맞춤) 순찰차에 잇습니다. 걷기용 뼈 보정 스크립트는 앉은 자세를 바꾸므로 뺍니다. 이미 앉힌 경찰관은 덮어쓰지 않습니다. **Capture Police Station**이 운전석 장면(`driver-side.png`, `driver-front.png`)도 찍습니다.
- 경찰관 외형은 모자·제복을 포함한 `Prefabs/Npc/Review/LittleMung_Police_Male.prefab`입니다. 공통 마스터 골격과 입·미소·눈 감기 채널을 사용하며, `NpcVisualBuilder`가 실제 몸·눈 높이에 캡슐과 시선을 맞춥니다. 별도의 모자를 중복해서 붙이지 않습니다. 경찰 여자 검수 사본도 준비되어 있지만 기존 네 경찰의 역할에는 배정하지 않습니다.
- 순찰차는 택시와 같은 본길(남쪽 끝 z=-25, 북쪽 끝 z=66)을 달리고, 택시 목적지와 같은 정차 지점을 씁니다(경찰서 자신은 빼고 10곳). 주차 칸은 (-9, -28.8)이고, 진입로는 동쪽 끝 정원수(-3.7, -27.8)를 피해 그 북쪽으로 지납니다.
- 주차장·순찰차 프리팹·경찰관 외형은 없을 때만 만들고, 이미 있으면 배치를 두고 연결(본길 설정·진입로 조절점·목적지·경광등·창구)만 맞춥니다. **Capture Police Station**은 검토용 화면을 `artifacts/unity/police-station/`에 저장합니다.
- 새 사물 단어는 경찰차·경찰관·주차장입니다.
- 경찰서 출입은 다른 장소처럼 `SpaceDoorway`가 맡습니다. 마을 경찰서 정면의 `Entrance/PoliceStationDoorway`(출입구 이름 `PoliceStationDoor`)에 닿으면 경찰서 장면의 `Entrance/TownDoorway`(`TownDoor`) 도착 지점(문 안쪽 2m, 창구를 봄)에 서고, 경찰서에서 그 문에 닿으면 마을 문 앞 1m(본길을 봄)에 나옵니다. 건물에 그려진 문짝(`PoliceStationDoor`)은 여닫지 않고, 출입구 프리팹의 문 그림은 끄고 막는 충돌만 남깁니다. 경찰관과 대화하며 신고하고 나오면 마을이 열릴 때 순찰차가 출발해 출동하는 모습을 봅니다. 매장 Builder는 경찰서 프리팹의 여닫이 문 기능과 예전 같은 장면 출입구 한 쌍을 지웁니다.
- 드럭스토어의 우산 통 두 개는 창가에 나란히 두어 진열대 앞 통로를 확보하고, 펼친 초록 우산 장식은 두지 않습니다. 표지판은 출입문 옆에 두며, 두 줄 문구는 판 안쪽 여백에 맞춰 크기를 조절합니다. 기존 프리팹에는 **Tools → A305 → World → Apply Drugstore Entrance Display**(`DrugstoreInteriorBuilder.ApplyEntranceDisplay`)로 배치와 글자 영역을 적용합니다.
- 거리 매장 천장에는 카메라를 막는 충돌이 있습니다. 위층이 없는 경찰서는 천장이 막지 않으면 내려다볼 때 카메라가 천장 위로 빠집니다(드럭스토어와 같은 문제). 매장 Builder는 충돌이 없는 기존 매장 프리팹에 충돌만 더합니다.

## 매장 실내 소품

`TownShopInteriorBuilder`는 거리 매장 6곳(경찰서 제외)과 [북쪽 상가](#북쪽-상가) 3동의 1·2층, 모두 12개 공간을 가구와 소품으로 채웁니다. 공간마다 묶음 프리팹 하나(`Prefabs/World/TownInteriors/<공간>Interior.prefab`)를 두고, 원점은 건물 앞면 바닥 가운데(문 z=0, 뒷벽 z=-7.8)입니다. 이 프리팹을 매장 건물 프리팹의 `Interior` 아래 그 층 높이(1층 0m, 2층 4m)에 끼웁니다. 매장 Builder 코드와 기존 가구(창구·이발 의자·세탁기 등)는 바꾸지 않습니다. 공간 안은 `Stations`·`Kitchen`·`Lobby`처럼 구역 묶음으로 나눕니다.

| 공간 프리팹 | 건물·층 | 더한 것 |
| --- | --- | --- |
| `BarberShopInterior` | 이발소 1층 | 이발대 서랍장·소독액 병·도구, 바퀴 도구함, 머리 건조기 의자, 샴푸 세면대와 의자, 수건·제품 선반, 가격판, 대기 의자·잡지 꽂이·코트걸이 |
| `BakeryInterior`, `BakeryLoungeInterior` | 빵집 1층, 2층 | 뒷벽 빵 선반, 진열대 조명·가격표, 창가 케이크 탁자, 계단참 아래 데크 오븐·쟁반 선반, 계단 아래 빵 상자·밀가루 포대 / 2층 깔개·의자·장식장·그림 |
| `MapleDinerInterior` | 햄버거 가게 1층 | 뒷벽 주방(튀김기·그리들·냉장고·조리대), 주문 카운터와 결제 단말기, 홀의 긴 테이블과 부스 좌석, 버거 메뉴와 재료 변경 안내판 |
| `PostOfficeInterior` | 우체국 1층 | 우편 분류 칸, 우편 수레, 소포 더미, 줄서기 기둥, 양식 탁자, 파란 우체통, 게시판 |
| `TownBankInterior` | 은행 1층 | 창구 의자·화면, 금고 문, 서류함, 대기 깔개, 안내 책자 꽂이, 정수기, 금리 안내판 |
| `LaundromatInterior` | 빨래방 1층 | 빨래 바구니·세제, 벽 선반, 세제 자판기, 빨래 수레, 옷걸이, 게시판, 동전 교환기 |
| `FlowerShopInterior` | 꽃집 1층 | 벽 화분 선반, 천장에 건 화분, 꽃 냉장고, 포장지와 꽃다발, 꽃 통, 물뿌리개 |
| `ArcadeInterior`, `BookshopInterior` | 오락실 1층, Paper & Leaf 2층 | 오락기 3대와 의자, 경품 진열, 동전 교환기 / 책 선반·책장, 독서 의자와 스탠드, 계산 자리 |
| `HomeGoodsInterior`, `TeaRoomInterior` | 생활용품점 1층, Leaf Tea Room 2층 | 장식장·진열 탁자·스탠드·베개·깔개 / 찻주전자·찻잎 단지 선반·조명·깔개·메뉴판 |

- 소품은 `Prefabs/World/TownInteriors/Props/`에 있습니다. [KayKit 가구·주방 모델](../../ThirdParty/CREDITS.md#마을-매장-실내)을 감싼 래퍼는 원본의 0.7배(주방 가구는 벽에 붙도록 앞뒤 0.42배)로 줄였고, 받은 모델에 없는 것은 둥근 도형으로 만든 조각입니다. 조각은 재질별로 메시를 합쳐 `Art/World/TownInteriors/Meshes/`에 두고, 재질은 `Art/World/TownInteriors/`에 둡니다. Tiny Treats·북쪽 상가 소품·집 책장은 기존 프리팹을 그대로 씁니다.
- 바닥에 놓는 큰 가구에만 이동 충돌을 둡니다. 상자 윗면이 겉모양보다 뜨면 `PropColliderShape`로 메시 모양 충돌로 바꾸고, 선반·탁자 위에 올린 재사용 프리팹(빵·케이크 받침·인형·계산기)은 이동 충돌을 뺍니다. 문 앞 통로, 직원 자리, 계단과 계단 입구는 비웁니다.
- 호버 단어는 뜻이 맞는 기존 단어를 다시 씁니다(시계·그림·깔개·단지·레인지·냉장고·싱크대 등). 맞는 단어가 없는 소품(주크박스·오븐 등)은 건물 단어가 뜹니다. 빨래방에서는 바구니·세제·접어 놓은 수건·빨래 수레·세제 자판기·행거·동전 교환기에 각 단어를 연결합니다. **Tools → A305 → World → Update Laundromat Props**로 빨래방의 단어 연결과 실내 식물 제거를 기존 배치에 적용합니다. 호버 영역은 매장 건물 프리팹에 둡니다.
- **Tools → A305 → World → Build Town Shop Interiors**는 없는 프리팹만 만들고 아직 끼우지 않은 건물에 끼웁니다. **Rebuild Town Shop Interiors (Overwrite)**는 코드로 바꾼 배치를 반영하려고 공간·소품 프리팹을 같은 GUID로 덮어씁니다. 프리팹에서 손으로 고친 내용은 사라집니다. **Capture Town Shop Interiors**는 공간마다 문 안쪽 시점과 천장을 걷은 내려다보기, 비교용 카페·호텔 실내와 모음 두 장을 `artifacts/unity/town-interiors/`에 저장합니다.
- 큰 가구를 바꾼 뒤에는 **Npc → Build Building Staff**로 매장 직원이 다닐 바닥을 다시 굽고, **ObjectHover → Export Backend Data**로 장소 단어(`backend/src/main/resources/content/object-word-bindings.json`)를 다시 내보냅니다.
- 공간 묶음과 다른 실내 집기는 건물별 매장 장면([매장 장면](#매장-장면))에만 있습니다. 편집 원본은 공간 프리팹·매장 건물 프리팹이고, 매장 장면은 그 건물 프리팹 인스턴스를 씁니다.

### 매장 장면

**Tools → A305 → World → Build Town Shop Scenes**(`TownShopSceneBuilder`)가 마을 매장 실내를 홈·카페·호텔·경찰서처럼 따로 장소 장면으로 만듭니다. 매장 문마다 장면 하나이고, 2층 문은 2층 가게 장면(`<건물>UpperInterior`)입니다.

- 매장 장면(`Scenes/ShopInteriors/<건물>Interior`)에는 경찰서 장면처럼 건물 프리팹을 원점에 두고 그 매장 공간만 남깁니다. 2층 가게는 그 층 바닥이 높이 0에 오도록 건물을 4m 내립니다. 직원 자리·여가 방문 지점은 장면을 만들 때 건물 기준으로 다시 맞춥니다. 플레이어·실내 카메라(`FirstDayShopBuilder.UseInteriorCamera`)·HUD·영업시간·창빛(`ShopSun`)과 실내 낮밤(`InteriorDaylight`)은 **Set Up Open Scene**과 같은 연결로 붙입니다.
- 문 안쪽에 마을로 나가는 출입구(`TownDoorway`, 이름 `TownDoor`)를 두고, 마을에서 들어오면 문 안쪽 2m에서 매장 안을 보고 섭니다. 마을의 매장 문 바깥에는 매장 장면으로 가는 출입구(`<매장>Doorway`, 이름 `<매장>Door`)를 두고, 매장에서 나오면 문 앞 1m에서 문을 등지고 섭니다. 매장 문은 홈·카페·호텔·경찰서 문처럼 마을과 매장 장면 모두에서 여닫지 않습니다(여닫이 동작 `ShopSwingDoor`와 감지 영역을 끔). 건물의 닫힌 문을 그대로 보이고 출입구 프리팹의 문 그림은 끕니다.
- 1층과 2층이 다른 가게인 건물(`LittleArcade`·`HomeLiving`)은 층마다 장면을 나누고 그 층 집기만 남깁니다(집기의 가장 낮은 곳이 건물 바닥에서 3.5m 이상이면 2층). 바닥·천장은 그 층의 바닥·천장이 되므로 두 층 장면에 모두 두고, 2층 가게로 오르는 공용 계단실·바깥 계단은 마을 통로라 매장 장면에 두지 않습니다. 매장 안 계단으로 오르는 복층(`MapleBakery`)은 한 장면입니다.
- 마을에서는 계단실 칸막이로 나뉜 오락실 건물(`LittleArcade`)의 1층 오락실·2층 서점 장면은 칸막이 없이 건물 폭 전체(8m×8m)를 씁니다(`NorthBlockInteriorBuilder.WidenIntoStairHall`). 층 사이 판(2층 바닥이자 1층 천장)과 뒷벽 마감은 건물 폭 한 장으로 바꿔 이음선이 없고, 오른쪽 벽 마감과 조명을 매장 쪽과 같게 둡니다. 1층은 앞벽을 오락실 문 자리만 비우고 다시 세워 거리 쪽 계단실 입구를 막고, 2층 서점 문은 마을에서처럼 서점 오른쪽 벽 앞쪽에 두어 같은 방향으로 들어옵니다. 넓어진 자리의 집기는 공간 배치(`TownShopInteriorLayouts`의 오락실·서점)에 있고, **Rebuild Arcade And Bookshop Interiors**로 두 공간 프리팹만 코드대로 다시 저장한 뒤 **Build Town Shop Scenes**를 실행합니다.
- 매장 직원은 그 건물 1층 매장 장면에 있고(마을에서 옮김), 일과에 맞춰 마을 문으로 드나듭니다. 플레이어가 매장 안에 있을 때 근무 10분 전이 되면 문 안쪽 도착 지점에 나타나 일하러 걸어가고, 근무가 끝나면 문으로 걸어 나갑니다([Npc 모듈](../Npc/README.md#출퇴근과-숙소)). 출근·여가 방문 NPC는 마을에서 실제 매장 문 앞(그 문의 도착 지점)까지 걸어가 들어갑니다. 2층 가게에는 직원이 없습니다. 장면마다 직원의 바닥을 굽고(`Data/Npc/WalkAreas/<장면>WalkArea`) 1층 안에서만 지내게 합니다.
- 마을에는 매장 안 바닥·천장·2층 바닥과 직원이 남지 않습니다. 따로 장면인 경찰서의 마을 쪽 실내도 지웁니다. 오락실 공용 계단실(2층 서점 문으로 가는 통로)과 생활용품점 바깥 계단은 마을에 남깁니다. 마을 보행 바닥(`TownSceneWalkArea`)도 다시 굽습니다.
- 이미 만든 매장 장면은 디자인을 두고 연결만 다시 맞춥니다. 건물 프리팹에 집기를 더하거나 바꾸면 매장 장면에 반영되고, 마을에는 들어가지 않습니다.

## 확인 방법

### 북쪽 상가

북쪽 상가 3곳도 매장 장면을 사용합니다. Little Arcade의 1층 오락실은 `1F LITTLE ARCADE` 간판 아래 앞면 문으로 인도에서 바로 들어갑니다. 2층 서점은 건물 앞에서 볼 때 왼쪽 입구의 열린 공용 계단실로 걸어 들어가 오른쪽으로 돌아 오르는 계단 끝 서점 문을 이용합니다. 공용 계단실의 계단과 바닥은 마을 씬에 남습니다.

| 기존 건물 앞 좌표 | 프리팹 | 층별 용도 | 출입 방식 |
| --- | --- | --- | --- |
| `(-7, 0.1, 21)` | `NorthBlock/MapleBakery` | 1층 베이커리, 2층 좌석 | 매장 안 복층 계단 |
| `(7, 0.1, 30)` | `NorthBlock/LittleArcade` | 1층 오락실, 2층 Paper & Leaf 서점 | 1층 앞면 출입구, 공용 계단실로 2층 진입 |
| `(-7, 0.1, 39)` | `NorthBlock/HomeLiving` | 1층 생활용품점, 2층 Leaf Tea Room | 1층 독립 출입구, 전면 외부 계단으로 2층 진입 |

**Tools → A305 → World → Build North Block Interior Sandbox**로 `Scenes/Sandbox/NorthBlockInteriorSandbox.unity`를 준비합니다. 기존 프리팹 디자인을 유지하며 없는 프리팹만 만듭니다. **Set Up North Block Tenant Entrances**는 초안의 단일 매장 구조에 층별 출입 구조가 없을 때 한 번 적용합니다. 외부 계단이 이미 있는 건물에는 계단 앞 `TEA ROOM 2F >` 안내판(`TenantEntrances/StairSign`)이 없을 때 기둥과 판을 만들고, 기존 안내판은 글자 영역만 판 안쪽으로 맞춥니다. **Fit Tea Room Stair Sign**으로 이 안내판만 갱신할 수도 있습니다. **Rebuild Little Arcade Stair Hall**은 기존 오락실 프리팹의 공용 계단실(계단·난간·칸막이·서점 문과 문 간판)과 앞면 오락실 문만 다시 만들고 간판·집기는 그대로 둡니다. 바꾼 뒤 **Build Town Shop Scenes**로 마을과 매장 장면의 문 연결을 다시 맞춥니다. **Fit Arcade Stair Hall Signs**는 계단실 안내만 맞춥니다. 계단실 입구 위에는 초록 판에 붙인 `2F BOOKSHOP` 안내판을, 계단을 다 올라와 마주 보는 앞벽에는 초록 판의 `2F PAPER & LEAF` 간판을 두고, 첫 계단 앞 `UPSTAIRS` 글자는 지웁니다. 안내 글자는 판 안쪽에 여백을 두고 한 줄로 맞추며, 글씨가 판 밖으로 나가지 않도록 크기를 자동 조정합니다. **Apply North Block Interiors**로 검토한 프리팹을 TownScene에 배치합니다. 기존 배경 인스턴스는 비활성 상태로 보존합니다. **Capture North Block Interiors**는 검토용 이미지를 `artifacts/unity/north-block/`에 저장합니다.

**Tools → A305 → World → Fit Tea Room Chairs**는 `HomeLiving` 2층의 의자 8개를 테이블에 맞춥니다. 의자는 원본의 60% 크기(높이 54cm)로 두고, 테이블 양옆 중심에서 1.15m 떨어뜨려 가장자리 사이에 약 15cm 여유를 둡니다. 테이블과 찻잔 배치는 유지하며, 공유 의자 프리팹과 다른 매장의 의자는 바꾸지 않습니다.

`SpaceTravelTests`는 우체국 문을 걸어 들어가고 나오며 마을과 우체국 장면이 바뀌어 한 장면만 남는지 확인합니다. `TownShopScenesTests`(EditMode)는 마을의 매장 문 11개가 각 매장 장면의 `TownDoor`로 이어지는지, 마을에 매장 안 구조와 직원이 남지 않았는지, 대표 매장 장면(우체국·오락실 2층 서점)의 플레이어·직원·나가는 문과 층별 집기를 확인합니다. Unity에서 `TownScene`을 직접 Play할 때는 Ben 튜토리얼을 완료하거나 건너뛴 뒤 시험합니다. 서버 없이 Play하면 1일차 오전 8시에서 시작하므로, 9시 전에는 우체국·은행처럼 늦게 여는 매장 문이 열리지 않습니다([영업시간](#영업시간)).

`Assets/Scenes/Production/HomeScene.unity`를 열고 Play합니다. 방 남쪽 문으로 나가면 마을 남동쪽 집 앞에 서고, 큰길 서쪽의 `CAFE`와 동쪽의 `HOTEL` 건물 문으로 들어갈 수 있습니다. 실내 남쪽 문으로 나오면 그 건물 앞으로 돌아갑니다. 조작 방법은 [Player 모듈](../Player/README.md)을 따릅니다.

공간 씬을 바로 열고 Play하면 씬에 놓인 플레이어 위치에서 시작합니다.

씬과 Scene List는 Editor 메뉴 **Tools → A305 → World → Build Spaces**(`Scripts/Editor/World/SpaceSceneBuilder.cs`)로 준비합니다. 플레이어 프리팹은 **Tools → A305 → Player → Build Sandbox**로 먼저 만들어 둡니다.

- 씬이 없으면 도형으로 만든 대체 공간으로 새로 만들고, 이미 있으면 디자인을 건드리지 않고 기능 연결만 다시 맞춥니다.
- 대체 공간 프리팹과 머티리얼은 없을 때만 만듭니다. 디자인 에셋으로 바꾼 뒤에도 다시 실행할 수 있습니다.
- 출입구 프리팹(`Prefabs/World/SpaceDoorway.prefab`)은 감지 영역·`ArrivalPoint`·연결만 다시 맞추고, 문 모델을 두는 `Visual` 아래는 유지합니다.

이 기능은 공간 자체가 배포용 씬이라 Sandbox 씬 대신 배포용 씬의 Play와 PlayMode 테스트로 확인합니다.

## 새 공간 씬 만들기

디자인이 정해진 뒤 새 공간을 추가할 때도 기존 공간과 같은 방식으로 기능을 연결합니다.

1. `Assets/Scenes/Production/<장소>Scene.unity`로 씬을 만들고 디자인합니다. 지형·건물·소품은 `Environment` 그룹 아래에 둡니다. 그룹이 아직 없으면 3번 도구가 만들어 줍니다.
2. 들어오고 나가는 곳에 `Prefabs/World/SpaceDoorway.prefab`을 놓고 아래 [출입구 연결](#출입구-연결)대로 이어지는 공간과 짝을 맞춥니다.
3. 씬을 연 상태에서 **Tools → A305 → World → Set Up Open Scene**(`Scripts/Editor/World/SpaceSceneSetup.cs`)을 실행합니다. 다음을 적용하고 씬을 저장한 뒤 Scene List 끝에 추가합니다.
   - 규약 그룹(`Systems`·`Environment`·`Characters`·`UI`·`Lighting`)이 없으면 만듭니다.
   - 루트의 기본 카메라는 지우고 루트의 조명은 `Lighting`으로 옮깁니다.
   - 플레이어가 없으면 출입구 이름 순으로 첫 출입구 앞에 놓습니다. 이미 놓은 플레이어 위치는 유지합니다.
   - 플레이어 카메라와 도착 처리(`SpaceArrival`)를 붙이고 서로 연결합니다. 도착 처리에는 재접속 위치 저장용 `ApiSettings`도 연결합니다. 배포용 장소 씬 5개에 이 연결만 다시 맞출 때는 **Tools → A305 → World → Connect Last Scene Saving**을 씁니다.
   - 사물 호버 처리와 툴팁([ObjectHover 모듈](../ObjectHover/README.md))을 붙이고 플레이어·카메라와 연결합니다.
   - 버튼 입력을 받는 `EventSystem`, 대화 처리와 대화 화면([Dialogue 모듈](../Dialogue/README.md)), 행인 제안 화면([Npc 모듈](../Npc/README.md))을 붙이고, 씬에 놓인 행인을 플레이어·대화 처리와 연결합니다.
   - 피드백·단어장 화면과 학습 처리([Learning 모듈](../Learning/README.md))를 붙이고 플레이어·대화 처리·`ApiSettings`와 연결합니다.
   - 미션 창과 미션 처리([Mission 모듈](../Mission/README.md))를 붙이고 대화 처리와 연결합니다.
   - 튜토리얼 안내 카드와 진행 처리([Tutorial 모듈](../Tutorial/README.md))를 붙이고, 위 기능들과 씬에 놓인 행인을 연결합니다.
   - 영업시간 처리와 화면 위 안내판([영업시간](#영업시간))을 붙이고 플레이어·영업시간 파일과, 마을로 나가는 출입구가 있으면 그 출입구와 연결합니다.
4. 루트에 그룹 밖 객체가 있으면 경고가 나옵니다. 지형·건물·소품은 `Environment`, NPC는 `Characters`처럼 규약 그룹 아래로 옮깁니다.
5. 새로 만든 씬을 Play로 열어 플레이어·카메라·도착 처리와 왕복 출입구 연결을 확인합니다. 공간 이동 로직을 바꿨다면 관련 PlayMode 테스트도 실행합니다. 기존 Scene List 전체를 순회하는 고정 배치 검사는 자동 테스트에 두지 않습니다.

도구는 여러 번 실행해도 기능 객체를 다시 만들지 않고, 디자인한 객체와 위치를 바꾸지 않습니다. 디자인을 고친 뒤 다시 실행해도 됩니다.

## 출입구 연결

1. 두 공간에 `Prefabs/World/SpaceDoorway.prefab`을 하나씩 배치합니다. 앞쪽(+z, `ArrivalPoint` 방향)이 플레이어가 서는 쪽입니다. 문 모델은 프리팹의 `Visual` 아래에서 바꿉니다.
2. 각 출입구의 `Doorway Id`, 이동할 씬(`Destination Scene`), 그 씬에서 나타날 출입구(`Destination Doorway Id`)를 서로 가리키게 입력합니다.
3. `ArrivalPoint`는 문 앞 감지 영역 밖에 둡니다. 감지 영역 안에 두면 도착하자마자 다시 이동합니다.

마을 출입문(집·카페·호텔·드럭스토어)에서는 문을 등지고 문 앞 인도 1m에 섭니다. 감지 영역은 문에서 0.6m 깊이까지 둡니다. 선 자리의 몸(반지름 0.33m)은 문 앞 0.67m까지만 와서 감지 영역에 닿지 않습니다. 문 쪽으로 걸으면 몸통보다 큰 머리(가장 큰 캐릭터 반지름 0.68m, `HeadClearance`)가 문짝에 먼저 닿아 몸이 0.475m에서 멈추므로, 감지 영역은 그보다 넉넉히 깊어야 들어갑니다. **Tools → A305 → World → Apply Town Door Arrival**(`TownProductionBuilder.ApplyDoorArrival`)이 TownScene의 출입문을 이 기준으로 맞춥니다. 변경한 출입문은 Play에서 실제 진입과 도착 위치를 확인합니다.

## 영업시간

장소마다 게임 시각 기준 영업시간이 있습니다. `Data/World/PlaceHours.json`은 `ai/tools/npc_life_export.py`가 NPC 생활 규칙에서 만들며, 장소 코드마다 늘 여는지(`alwaysOpen`)와 여는 시각·닫는 시각(`"HH:MM"`)을 둡니다. 여는 시각부터 열고 닫는 시각부터 닫습니다. 닫는 시각이 여는 시각보다 이르면 자정을 넘겨 다음 날 닫습니다. 파일에 없는 장소(플레이어의 집 `HOME`)는 늘 열려 있고, 마을(`TOWN`)·호텔·드럭스토어는 늘 엽니다.

- **들어가기 거절**: 영업시간이 아닌 장소의 문에 닿으면 들어가지 않고 화면 위 가운데에 "카페는 지금 영업시간이 아니에요 · 07:00–21:00"을 3초 띄웁니다. 문(`SpaceDoorway`)은 이동할 씬의 장소 코드(`PlaceScenes`, 마을 매장은 매장 코드)로 판정합니다. 나오는 문은 막지 않습니다. 튜토리얼이 이동을 잠근 동안에는 튜토리얼의 잠금 안내가 먼저 나옵니다.
- **영업 마감**: 머무는 장소가 닫히면 그때부터 게임 시간으로 30분(`ClosingCountdown.GraceMinutes`)을 세며 "영업이 끝났어요. N분 후 마을로 이동합니다"를 띄웁니다. 게임 시계를 따르므로 대화·튜토리얼로 시계가 멈춘 동안에는 줄지 않습니다. 그 사이 다시 열거나 장소를 나오면 안내를 끕니다. 남은 시간이 다 지나면 그 씬의 마을 출입구(`exitToTown`)로 마을의 그 장소 문 앞에 세웁니다. 마을 매장 장면도 같습니다. 튜토리얼 잠금과 상관없이 옮기지만, 대화 중처럼 플레이어가 움직일 수 없는 동안에는 기다렸다가 옮깁니다.
- **마을 매장의 장소 코드**: `PlaceScenes`가 매장 장면마다 장소 코드와 안내 이름을 둡니다. 거리 매장은 `TownStorefrontBuilder.Storefronts`의 `PlaceCode`·`KoreanName`(택시 목적지와 같은 코드)과 같고, 북쪽 상가는 1층 매장(`BAKERY` 베이커리, `ARCADE` 오락실, `HOME_STORE` 생활용품점)을 씁니다. 같은 건물 2층의 서점·찻집은 그 건물의 영업시간을 따릅니다. 새 매장 건물을 더하면 이 표에도 더합니다.
- **연결**: 장소 씬과 마을 매장 장면에는 **Tools → A305 → World → Connect Opening Hours**(`OpeningHoursBuilder`)가 `Systems/OpeningHours`와 `UI/HudNotice`를 하나씩 두고 플레이어·영업시간 파일·마을 출입구를 연결합니다. 이 메뉴는 영업시간 연결만 바꾸도록 사물 단어 등록 없이 씬을 저장합니다. 새로 꾸미는 씬은 **Set Up Open Scene**이 함께 붙입니다.

## 테스트

메인스트리트의 건물·캐릭터 크기와 확장 거리는 `Assets/Scenes/Sandbox/TownMainstreetSandbox.unity`에서 별도로 확인합니다. **Tools → A305 → World → Build Mainstreet Sandbox**로 만들며, 전용 데이터 에셋과 비율 대체물을 사용합니다. 배포 씬과 공용 플레이어 설정은 바꾸지 않습니다. [배치·수치 조정·검수 방법](../../../../../docs/unity/mainstreet-sandbox.md)을 따릅니다.

| 어셈블리 | 위치 | 검증 |
| --- | --- | --- |
| `A305.World.Tests` | `Assets/Tests/EditMode/World/` | 택시 목적지·경찰 신고 대기열과 순찰차 출동 단계, 차가 도는 길·신호·택시 세우기, 공간 이동과 기능 연결 도구, 재접속 위치 저장, 사물 이동 Collider, 거리 매장 직원과 색 바꾸기, 영업시간·마감 남은 시간과 장소 씬 연결, 마을 매장 장면의 문 연결·마을 실내 정리(`TownShopScenesTests`) |
| `A305.World.PlayModeTests` | `Assets/Tests/PlayMode/World/` | 대표 공간 전환의 도착·화면 덮기·중첩 로드, 마을↔우체국 장면 교체(한 장면만 남음), 닫힌 장소(카페·우체국) 출입 막기와 마감 뒤 마을로 옮기기 |

`A305.World.PlayModeTests`는 `TestGameClock`으로 게임 시각을 고정합니다. 운영 데이터의 가게는 모두 24시간 영업하므로 `OpeningHoursTests`는 카페·우체국의 테스트용 시간표를 넣어 출입 거절·조명 전환·마감 퇴장을 검증하고, 종료 시 24시간 영업 기본값으로 복원합니다. `SpaceTravelTests`는 오후 1시로 고정합니다.

실행 방법은 [프론트엔드 개발 지침](../../../../AGENTS.md)을 따릅니다.

## 거리·교통 구성

**Tools → A305 → World → Apply American Street Details**는 차선·횡단보도·신호등과 거리 소품을, **Apply Town Street Life**는 차량·생활 소품·택시 기사를 TownScene에 구성합니다. 기존 묶음이 있으면 배치를 유지합니다. 외부 모델과 출처는 `Assets/ThirdParty/CREDITS.md`에 기록합니다.

`CarLoopRoute`는 순환 길과 정차 위치를, `TrafficSignalCycle`은 신호 주기를 계산합니다. 경찰서 순찰차는 [경찰서와 순찰차](#경찰서와-순찰차)를 따릅니다. `LoopingCar`는 신호·장애물에 맞춰 정지하고, `TaxiFare`와 `TaxiRide`는 가까운 택시에 타서 기사 Joe(`TAXI_DRIVER`)와 대화하는 흐름을 맡습니다. 뒷좌석 승객 시점과 목적지 이동·하차는 [택시 안내](../../../../../docs/unity/taxi-ride.md)를 따릅니다.

대화·단어장·피드백·대화 노트는 클라이언트의 별도 일시 정지 상태를 사용해 서버 응답 전에도 즉시 시계를 멈춥니다. 시작·종료와 화면 열기·닫기에는 WORLD-07 신호를 바로 보내고, 멈춤 상태와 직전 요청 이후 실제로 진행한 초를 알려 열기 전 진행 시간을 보존하고, 닫는 순간 시각이 뛰지 않게 합니다. 튜토리얼의 `IsHeld` 잠금은 별도로 유지합니다. 마을의 입점 건물은 각 출입구의 장소 영업시간에 따라 조명·창 발광을 끄고 다시 켭니다.

새로고침으로 대화 화면이 닫히면 첫 WORLD-07 신호의 `interactionPaused: false`, `activeSeconds: 0`으로 시계를 재개합니다. 서버에 남은 `ACTIVE` 대화는 같은 NPC와 이어하기 위한 기록으로 보존하며 시간 정지 근거로 쓰지 않습니다. 진행 초를 보내지 않는 이전 클라이언트는 기존 서버 대화 기준을 유지합니다.

`SpaceTravel.TryRestoreReviewPosition`은 복습 이전에 저장한 같은 공간의 자리·시점을 기존 이동 커튼으로 복원합니다. 이동 상태와 커튼·이동 잠금은 일반 문 전환과 같이 해제하며 중복 복귀를 받지 않습니다. 다른 공간 씬(마을 매장 포함)으로의 복귀는 먼저 기존 `TryTravel`로 옮긴 뒤 이 경로를 사용합니다.
