# 마을 상세 자산 스트리밍

`TownScene`은 플레이어 주변 구역의 상세 메시·재질과 메시 충돌 형상만 AssetBundle에서 불러온다. 멀어진 구역은 렌더러·콜라이더의 참조를 끊고 번들의 소유 자산을 해제한다. 먼 건물은 상세 자산을 참조하지 않는 원거리 형상으로 남긴다. 원거리 형상은 건물에서 길이 1.2m 이상인 부재마다 그 부재의 색을 입힌 단순 상자를 두고 구역당 한 메시(`Assets/Art/World/TownStreaming/Distant/`)로 묶은 것이다. 색은 공용 팔레트 텍스처 한 장(`DistantPalette.png`)에서 읽어 모든 구역이 재질 하나를 함께 쓴다. 가로수와 가로등은 메시 하나를 함께 써서 내려도 메모리가 줄지 않으므로 상주시키고, `NpcResidence`도 건물 단위로 묶는다.

도로·바닥, 하늘·외곽 배경·개발 안내 구름, 플레이어·NPC·이동 차량과 문·사물 단어·이동 논리는 상주한다. NPC 상태나 문 연결을 구역 로드 때마다 다시 만들지 않는다. 여러 구역이 함께 쓰는 자산은 공통 번들로 분리하며, 마을을 떠날 때 상세 번들과 공통 번들을 모두 해제한다.

NPC가 플레이어와 떨어진 곳에서도 걸어 다니므로 주거 입구의 `ResidencePaving` 포장과 충돌면도 상주한다. 보행에 필요한 바닥을 건물의 상세 외관과 함께 내리지 않는다.

## 조절값

`Assets/Data/World/TownStreamingSettings.asset`에서 조절한다.

| 항목 | 기본값 | 의미 |
| --- | --- | --- |
| Cell Size Meters | 24m | 제작 시 상세 구역을 나누는 격자 크기 |
| Load Distance Meters | 28m | 플레이어와 구역 외곽 사이의 수평 거리가 이 값 이하면 미리 읽기 |
| Unload Distance Meters | 44m | 이미 읽은 구역이 이 거리보다 멀어지면 해제 |
| Refresh Interval Seconds | 0.5초 | 이동 중 구역 갱신 간격 |

로드 거리보다 해제 거리를 크게 두어 경계 근처에서 반복 다운로드하지 않는다. 구역은 건물 전체를 같은 묶음으로 유지하므로 중심점 거리나 고정 개수로 판단하지 않고 실제 외곽 Bounds를 사용한다. 격자 크기를 바꾸면 제작 도구를 다시 실행한다.

## 디자인 수정과 재생성

- 환경 디자인 원본: `Assets/Scenes/Sandbox/TownStreaming/TownAuthoring.unity`의 `Environment`. 기존 건물·소품 프리팹 연결을 유지한다.
- 배포 씬: `Assets/Scenes/Production/TownScene.unity`.
- 배포 환경 프리팹: `Assets/Prefabs/World/TownStreaming/Environment.prefab`.
- 상세 제작 데이터: `Assets/Art/World/TownStreaming/Chunks/`.
- 읽기 가능한 충돌 전용 사본: `Assets/Art/World/TownStreaming/Collision/`. 원본 모델의 가져오기 설정은 바꾸지 않는다.

건물 추가·층수·거리 배치는 디자인 원본에서 수정하고 **Tools → A305 → World → Build Town Streaming**을 실행한다. 도구는 환경을 분리하고 배포 씬의 현재 플레이어·카메라·시스템·UI 연결을 유지한다. 환경 밖의 조명·시스템 변경은 배포 씬에서 관리한다. 생성된 환경 프리팹과 상세·충돌 데이터는 직접 디자인하는 원본으로 사용하지 않는다.

건물 전체를 같은 구역으로 묶으려면 `Environment` 바로 아래에 이름이 `Building`으로 끝나는 루트를 두거나 `BackgroundBuildings`의 자식으로 배치한다. 기존 `DrugstoreFront`도 건물 단위로 취급한다. 새 건물을 추가한 뒤 생성 결과의 구역 Bounds와 원거리 형상, 문 앞 보행 바닥을 함께 확인한다.

원본을 처음 보존할 때만 현재 배포 씬을 복사한다. 재생성할 때는 원본의 환경과 배포 씬의 기능 참조를 다시 연결하며, 배포 프리팹을 Unpack하지 않는다. 새로 배치한 사물의 공용 단어·부분 영역은 원본에서 기존 에셋으로 연결한다. 원거리 형상은 같은 건물의 표시용 대체 모습이며 별도의 학습 사물을 추가하지 않는다.

## 실행과 빌드

Editor용 번들은 `Library/TownStreaming/StandaloneWindows64/<콘텐츠 해시>/`에 생성한다. 저장소에 바이너리 캐시를 넣지 않으며, 다른 작업 환경에서 처음 Play할 때 누락된 캐시를 준비한다. **Tools → A305 → World → Verify Town Streaming**으로 실제 마을 구역 이동과 카페 왕복을 확인할 수 있다. 검수 캡처와 구역·번들 기록은 저장소 루트의 `artifacts/town-streaming/`에 로컬로 보관한다.

대상 플랫폼용 번들은 플레이어 빌드에 진입하기 전에 별도 단계로 생성한다. 빌드 전 처리기는 준비한 파일을 결과물의 `StreamingAssets/TownStreaming/`에 등록한다. 기본 Editor 빌드와 프로젝트의 웹 빌드 도구는 이 순서를 함께 적용한다. 다른 스크립트에서 `BuildPipeline.BuildPlayer`를 직접 호출한다면 먼저 `TownStreamingBuilder.PrepareBundles`를 호출한다.

웹은 PC용 Generic과 모바일 GPU용 ASTC를 구분하고 웹 로더와 같은 GPU 지원 조건으로 선택한다. 두 형식의 웹 빌드는 기존 `WebGlBuild.BuildBothTextureFormats` 흐름을 사용한다. 원격 파일은 `UnityWebRequestAssetBundle`로 읽으며, 콘텐츠 해시가 바뀌면 별도 URL을 사용한다. 새 패키지나 외부 유료 서비스는 필요하지 않다.

## 장소 이동과 메모리 확인

다른 장소로 갈 때는 화면을 덮은 뒤 진행 중인 Town 로드를 정리하고, 상세·공통 번들과 이전 씬을 해제한다. 미사용 자산 정리가 끝난 다음 새 장소를 불러온다. Town에 재진입하면 도착 출입구 주변의 첫 상세 구역을 준비한 뒤 화면을 걷는다. 재방문 속도를 위해 이전 장소 전체를 메모리에 남기는 정책은 사용하지 않는다.

밤의 재질 사본은 상세 자산 교체 전에 원본으로 복원하고 참조를 비운다. 새 구역에 현재 밤낮·영업 상태를 다시 적용하며 조명 세기가 누적되지 않게 한다.

검수에서는 마을의 양 끝 이동·복귀, 실내 왕복, 밤의 창문·가로등, 충돌·문·사물 단어 연결을 확인한다. 마을 밖에서 Town 번들이 남지 않는지와 반복 왕복 시 살아 있는 자산이 누적되지 않는지를 함께 본다. Editor 전체 할당량이나 웹 힙의 예약 크기는 상세 자산의 실제 사용량과 다르므로, 실기기 메모리 절감량으로 그대로 해석하지 않는다. 웹 빌드는 브라우저 네트워크 요청과 Unity Profiler로 별도 확인한다.
