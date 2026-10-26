# 리틀 멍 플레이어 확인

이미 생성한 여성 캐릭터를 기존 `PlayerMover`와 `CharacterAnimationDriver`에 연결한 전용 검수 씬이다. 공용 Player 프리팹과 Production 씬에는 반영하지 않는다. 얼굴 표정·립싱크는 [후속 NPC 계획](character-integration-plan.md)에서 다룬다.

## 열기와 조작

1. 분리 프로젝트의 `frontend/UnityClient`를 Unity 6000.3.26f1로 연다.
2. Project에서 `Assets/Scenes/Sandbox/LittleMungPlayerSandbox.unity`를 연다.
3. Play를 누르고 Game 화면을 한 번 클릭한다.
4. WASD로 이동, Shift를 누른 채 이동하면 달리기, Space로 점프한다.
5. 마우스 오른쪽 버튼을 누르고 드래그하면 시점을 돌리고, 휠로 확대·축소한다.
6. 왼쪽 계단, 오른쪽 경사로, 앞쪽 벽에서 움직임을 확인한다.

이 씬에는 생성/API 키 입력이 필요하지 않다. 메뉴 `Tools → A305 → Player → Build Little Mung Sandbox`는 누락된 전용 에셋과 씬을 구성한다. 이미 있는 전용 프리팹·컨트롤러·씬은 보존한다.

## 연결 구조와 에셋

| 역할 | Unity 프로젝트 기준 경로 |
| --- | --- |
| 플레이어 프리팹 | `Assets/Prefabs/Player/LittleMung/LittleMungPlayer.prefab` |
| 모델·텍스처·머티리얼·대기 클립·Animator | `Assets/Art/Player/LittleMung/` |
| 이동·카메라 수치 | `Assets/Data/Player/LittleMung/Movement.asset`, `Camera.asset` |
| 외부 모션 | `Assets/ThirdParty/MixamoLocomotion/Walk.fbx`, `Run.fbx`, `Jump.fbx` |
| 생성 코드 | `Assets/Scripts/Editor/Player/LittleMungPlayerBuilder.cs`, `LittleMungAnimationBuilder.cs` |
| 조작 통합 테스트 | `Assets/Tests/PlayMode/Player/LittleMungPlayerTests.cs` |

- 이동 루트의 CharacterController가 위치를 바꾼다. 모델 Animator의 Root Motion은 꺼 두어 이동이 중복 적용되지 않는다.
- `Speed`로 Idle/Walk/Run을 혼합하고, `IsGrounded`와 `VerticalSpeed`로 Rise/Fall/Land를 전환한다. 점프를 고정 재생 시간만으로 판단하지 않는다.
- Humanoid가 정규화한 애니메이션 자세를 기준으로 +Z 정면과 발 높이를 맞춘다. 원본 FBX의 바인드 방향을 다시 회전시켜 이중 보정하지 않는다.
- 모델과 기본 색 텍스처는 기존 재질 수정본의 별도 복사본이다. 셰이더는 URP Lit이며 색 텍스처를 Normal Map으로 사용하지 않는다.
- 이동 설정 기본값은 걷기 0.8 m/s, 달리기 1.7 m/s, 점프 높이 0.45 m다. 짧은 다리의 현재 애니메이션 보폭에 맞춘 초기 조작값이며 최종 기획 수치가 아니다.
- `Walk.anim`과 `Run.anim`은 원본 Mixamo 이동 클립의 복사본이다. 걷기의 왼발 비틀림·발목 굽힘과 달리기의 왼발 비틀림을 오른발의 반대 보행 주기 곡선으로 맞춘다. 보폭·무릎·상체 곡선은 유지한다. 이 모델용 보정이며 다른 캐릭터에 검증 없이 일반화하지 않는다.
- Idle은 Mixamo Jump 종료 자세를 바탕으로 호흡 변화를 추가했다. 외부 모션 사용 조건은 `Assets/ThirdParty/CREDITS.md`를 따른다.
- 다른 씬에 넣을 때 `PlayerMover.cameraTransform`과 `PlayerCameraRig.followTarget`을 연결해야 한다. 전용 Builder에서는 `PlayerSandboxBuilder.ConnectPlayerAndCamera`를 재사용한다.

## 검수와 한계

자동 테스트는 입력 이동·회전·달리기 속도·점프/착지 전환, 실제 다리 본 변화, 몸의 정면, 정지 시 루트 이동 없음, 벽 충돌·계단·경사로 통과를 확인한다. 프레임 간격을 고정하고 가상 키보드 이벤트를 사용한다. 사용자의 실제 키보드나 화면은 제어하지 않는다.

시각적으로는 정면·측면에서 발 접지와 보폭, 급회전 때 미끄러짐, 무릎·어깨 변형, 소매·반바지 관통을 확인한다. 단위 테스트 통과는 모든 메시 관통이 없다는 뜻이 아니다. 발 IK나 지형별 발바닥 정렬은 없으므로 경사·계단에서 완전한 발 접지를 보장하지 않는다. 현재 자동 리깅 모델의 세부 얼굴·옷 가중치를 새로 조형하지 않는다.

PlayMode 테스트에서 `LittleMungPlayerTests`를 실행한다. 배치 실행에서는 `-runTests -testPlatform PlayMode -testFilter LittleMungPlayerTests`를 사용하고 `-quit`은 함께 쓰지 않는다. 실제 게임 카메라·정면·측면 캡처는 `CharacterRespondsToWalkRunJumpAndReturnsToIdle` 테스트만 선택하여 `-playerCaptureOutput <저장 폴더>`를 추가한다. 캡처 실행에는 `-nographics`를 쓰지 않는다.
