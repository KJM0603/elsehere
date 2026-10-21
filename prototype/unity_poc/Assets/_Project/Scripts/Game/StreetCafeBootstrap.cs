using A305.Dialogue;
using A305.Npc;
using A305.Player;
using A305.WebBridge;
using A305.World;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace A305.Game
{
    /// <summary>
    /// 거리·카페 프로토타입 장면을 코드로 조립한다: 벽돌 상점가 마을, 플레이어(R3 인형), 카페 직원 Emma(R4),
    /// 행인 Alex(R1), 말 걸기 없는 이웃(카페 손님 R6, 보도 R2, 벤치 R5), 따라가는 카메라, 브라우저 통로, 대화 전환.
    /// 하늘색 배경, 따뜻한 햇빛, 가벼운 색 보정·비네트로 참고 그림(BRICK MAINSTREET v2)의 밝은 분위기를 낸다.
    /// </summary>
    public class StreetCafeBootstrap : MonoBehaviour
    {
        private const int IgnoreRaycastLayer = 2;

        [SerializeField]
        [Tooltip("URP Lit 무광 재질. 마을·인형이 복제해 쓴다. PocBuild.CreateGameScene이 연결한다")]
        private Material matteMaterial;

        private void Start()
        {
            if (matteMaterial == null)
            {
                Debug.LogError("matteMaterial이 연결되지 않았습니다. PocBuild.CreateGameScene으로 씬을 다시 만드세요.", this);
                enabled = false;
                return;
            }

#if UNITY_WEBGL && !UNITY_EDITOR
            // 대화창(HTML) 입력칸에 글을 칠 수 있게 Unity가 키보드를 독차지하지 않는다. Unity는 캔버스를 눌렀을 때만 키를 받는다.
            WebGLInput.captureAllKeyboardInput = false;
#endif
            var town = new GreyboxTown(matteMaterial, Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf"));
            town.Build();
            SetUpLighting();

            ThirdPersonMover player = CreatePlayer(town.PlayerSpawn, -90f);
            FollowCamera followCamera = CreateCamera();
            followCamera.Initialize(player.transform, -90f);
            town.AttachViewHelpers(player.transform, followCamera.transform);
            player.Initialize(followCamera.transform);

            NpcTalkTarget emma = CreateNpc("emma", PlaceholderDollLooks.R4, town.BaristaSpot, 180f, false);
            NpcTalkTarget alex = CreateNpc("alex", PlaceholderDollLooks.R1, town.PedestrianSpot, 90f, true);
            CreateDoll("CafeGuest", PlaceholderDollLooks.R6, town.CafeGuestSpot, -150f);
            CreateDoll("NeighborBySidewalk", PlaceholderDollLooks.R2, town.SidewalkNeighborSpot, 200f);
            CreateDoll("NeighborByBench", PlaceholderDollLooks.R5, town.BenchNeighborSpot, 20f);

            var bridge = new GameObject(BrowserBridge.GameObjectName).AddComponent<BrowserBridge>();
            var mouseLook = followCamera.gameObject.AddComponent<MouseLook>();
            var director = gameObject.AddComponent<DialogueDirector>();
            mouseLook.Initialize(followCamera, followCamera.GetComponent<Camera>(), bridge, director.IsWithinReach);
            director.Initialize(bridge, player, followCamera, mouseLook, town.PathTo, new[] { emma, alex });
            bridge.Send(new BrowserCommand { cmd = "ready", text = Application.unityVersion });
        }

        private static void SetUpLighting()
        {
            RenderSettings.ambientMode = AmbientMode.Flat;
            RenderSettings.ambientLight = TownPalette.Ambient;
            var sun = new GameObject("Sun", typeof(Light)).GetComponent<Light>();
            sun.type = LightType.Directional;
            sun.color = TownPalette.Sun;
            sun.intensity = 1.15f;
            sun.shadows = LightShadows.Soft;
            sun.shadowStrength = 0.45f;
            sun.transform.rotation = Quaternion.Euler(48f, -35f, 0f);
        }

        // 색을 살짝 진하게, 화면 가장자리를 조금 어둡게. 빛 번짐(Bloom)은 발광 재질이 없어 쓰지 않는다.
        private static void SetUpPostProcessing(Camera gameCamera)
        {
            gameCamera.GetUniversalAdditionalCameraData().renderPostProcessing = true;
            var profile = ScriptableObject.CreateInstance<VolumeProfile>();
            ColorAdjustments color = profile.Add<ColorAdjustments>(true);
            color.saturation.Override(10f);
            color.contrast.Override(6f);
            Vignette vignette = profile.Add<Vignette>(true);
            vignette.intensity.Override(0.2f);
            vignette.smoothness.Override(0.45f);

            var volume = new GameObject("PostProcessing").AddComponent<Volume>();
            volume.isGlobal = true;
            volume.sharedProfile = profile;
        }

        private ThirdPersonMover CreatePlayer(Vector3 position, float yawDegrees)
        {
            Transform root = CreateDoll("Player", PlaceholderDollLooks.R3, position, yawDegrees).transform;

            // 인형의 캡슐 충돌체 대신 CharacterController 하나로 움직인다
            foreach (Collider dollCollider in root.GetComponentsInChildren<Collider>())
            {
                Destroy(dollCollider);
            }

            // 조준점 광선과 카메라 벽 검사가 내 인형에 맞지 않게 Ignore Raycast 층에 둔다
            foreach (Transform part in root.GetComponentsInChildren<Transform>())
            {
                part.gameObject.layer = IgnoreRaycastLayer;
            }

            var controller = root.gameObject.AddComponent<CharacterController>();
            controller.height = PlaceholderDollBuilder.HeightMeters + 0.05f;
            controller.radius = 0.22f;
            controller.center = new Vector3(0f, (PlaceholderDollBuilder.HeightMeters + 0.05f) / 2f, 0f);
            controller.stepOffset = 0.25f;
            return root.gameObject.AddComponent<ThirdPersonMover>();
        }

        private static FollowCamera CreateCamera()
        {
            var cameraObject = new GameObject("Main Camera", typeof(Camera), typeof(AudioListener));
            cameraObject.tag = "MainCamera";
            var gameCamera = cameraObject.GetComponent<Camera>();
            gameCamera.clearFlags = CameraClearFlags.SolidColor;
            gameCamera.backgroundColor = TownPalette.Sky;
            gameCamera.fieldOfView = 50f;
            gameCamera.nearClipPlane = 0.05f;
            gameCamera.farClipPlane = 300f;
            SetUpPostProcessing(gameCamera);
            return cameraObject.AddComponent<FollowCamera>();
        }

        private NpcTalkTarget CreateNpc(string npcId, PlaceholderDollLook look, Vector3 position, float yawDegrees, bool callsOutFirst)
        {
            var npc = CreateDoll($"Npc_{npcId}", look, position, yawDegrees).AddComponent<NpcTalkTarget>();
            npc.Configure(npcId, callsOutFirst);
            return npc;
        }

        // 바깥 오브젝트(위치·방향, +Z가 얼굴 쪽) 아래에 인형 몸을 180도 돌려 붙인다. 흔들림은 몸에만 준다.
        private GameObject CreateDoll(string objectName, PlaceholderDollLook look, Vector3 position, float yawDegrees)
        {
            var root = new GameObject(objectName);
            root.transform.SetPositionAndRotation(position, Quaternion.Euler(0f, yawDegrees, 0f));

            GameObject body = PlaceholderDollBuilder.Build(look, matteMaterial);
            body.transform.SetParent(root.transform, false);
            body.transform.localRotation = Quaternion.Euler(0f, 180f, 0f);
            body.AddComponent<DollIdleSway>();
            return root;
        }
    }
}
