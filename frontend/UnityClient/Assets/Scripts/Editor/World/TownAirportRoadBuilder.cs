using System.Linq;
using A305.EditorTools.Common;
using A305.EditorTools.ObjectHover;
using A305.EditorTools.Weather;
using A305.World;
using TMPro;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using static A305.EditorTools.World.AirportInteriorFinishBuilder;

namespace A305.EditorTools.World
{
    public static class TownAirportRoadBuilder
    {
        public const float TerminalDoorX = -91.8f;
        private const float ShopBackX = -14.6f;
        private static readonly Color Cream = new Color(.88f, .85f, .75f);
        private static readonly Color Teal = new Color(.12f, .28f, .31f);

        [MenuItem("Tools/A305/World/Extend Town Road To Airport")]
        public static void Build()
        {
            if (!BuilderTools.CanBuild())
                return;
            GameObject terminal = BuilderTools.CreatePrefabIfMissing(
                AirportSceneBuilder.Folder + "/TownAirportTerminalBuilding.prefab",
                Terminal
            );
            var scene = EditorSceneManager.OpenScene(TownStreamingBuilder.AuthoringScene);
            var groups = BuilderTools.EnsureGroups(scene);
            Transform environment = groups.Environment;
            foreach (Transform item in environment.GetComponentsInChildren<Transform>(true))
            {
                // 다시 실행하면 앞에서 교체한 경계 구간이 목록에 남아 있다.
                if (item == null)
                    continue;
                bool oldEntrance =item.name == "CrossStreetEnd14m" && item.position.x < 0;
                bool airportCloud =
                    (
                        item.name.Contains("Airport")
                        || (item.name == "FloatingNotice" && item.position.x < 0)
                    ) && item.IsChildOf(environment.Find("FutureDistrictClouds"));
                if (oldEntrance || airportCloud)
                {
                    item.gameObject.SetActive(false);
                    PrefabUtility.RecordPrefabInstancePropertyModifications(item.gameObject);
                }
                if (item.name == "SideBoundary" && item.position.x < 0)
                    OpenBoundary(item);
            }
            Transform surfaces = environment.Find("TownMainstreet/StreetBase");
            ReplaceGroup(surfaces, "AirportRoadSurface", out Transform ground);
            ReplaceGroup(environment, "AirportAccessDressing", out Transform dressing);
            Part(
                "AccessGrass",
                ground,
                new Vector3(-67.5f, -.23f, 10),
                new Vector3(115, .3f, 80),
                new Color(.48f, .63f, .32f),
                "grass"
            );
            for (int index = 0; index < 7; index++)
            {
                float x = -23 - index * 10;
                Part(
                    "AccessRoad",
                    ground,
                    new Vector3(x, -.03f, 10),
                    new Vector3(10, .1f, 7),
                    new Color(.26f, .31f, .4f),
                    "road"
                );
                foreach (int side in new[] { -1, 1 })
                {
                    Part(
                        "AccessSidewalk",
                        ground,
                        new Vector3(x, .04f, 10 + side * 4.45f),
                        new Vector3(10, .18f, 1.9f),
                        Cream,
                        "floor"
                    );
                    Part(
                        "AccessCurb",
                        ground,
                        new Vector3(x, .06f, 10 + side * 3.6f),
                        new Vector3(10, .2f, .16f),
                        Cream,
                        "wall"
                    );
                    Part(
                        "AccessCenterLine",
                        ground,
                        new Vector3(x, .025f, 10 + side * .13f),
                        new Vector3(10, .012f, .1f),
                        new Color(.98f, .78f, .27f),
                        "road"
                    );
                    // 첫 북쪽 자리는 NPC 숙소 앞마당이라 비워 둔다.
                    if (index > 0 || side < 0)
                        Instance(
                            "Assets/Prefabs/World/MainstreetArt/GardenTreeV2.prefab",
                            dressing,
                            new Vector3(x, .02f, 10 + side * 6.5f)
                        );
                    Instance(
                        "Assets/Prefabs/World/MainstreetArt/StreetLampV2.prefab",
                        dressing,
                        new Vector3(x + 3, .1f, 10 + side * 4.8f)
                    );
                }
            }
            Part(
                "TerminalForecourt",
                ground,
                new Vector3(-90, .04f, 10),
                new Vector3(8, .18f, 26),
                Cream,
                "floor"
            );
            foreach (int side in new[] { -1, 1 })
            {
                Part(
                    "AccessParking",
                    ground,
                    new Vector3(-81, -.02f, 10 + side * 10),
                    new Vector3(12, .1f, 6),
                    new Color(.34f, .39f, .43f),
                    "road"
                );
                for (int bay = 0; bay < 4; bay++)
                    Part(
                        "ParkingStripe",
                        dressing,
                        new Vector3(-86 + bay * 3, .04f, 10 + side * 10),
                        new Vector3(.1f, .012f, 5),
                        Cream,
                        "road"
                    );
                Instance(
                    "Assets/Prefabs/World/MainstreetArt/ParkBench.prefab",
                    dressing,
                    new Vector3(-89, .14f, 10 + side * 8)
                );
            }
            CloseCorridor(environment, ground, dressing);
            CoverWithClouds(environment);
            Barricade(dressing, new Vector3(-25, 0, 10));
            BuilderTools.UpdatePrefabIfExists(
                AirportSceneBuilder.Folder + "/TownAirportTerminalBuilding.prefab",
                root => DetailTerminal(root.transform)
            );
            Transform previous = environment.Find("TownAirportTerminalBuilding");
            if (previous != null)
                Object.DestroyImmediate(previous.gameObject);
            BuilderTools.InstantiatePrefab(
                terminal,
                environment,
                new Vector3(-92, .1f, 10),
                Quaternion.Euler(0, 270, 0)
            );
            ObjectWordRegistration.PrepareSource();
            BuilderTools.SaveScene(scene, TownStreamingBuilder.AuthoringScene);
            TownStreamingBuilder.Build();
            BuilderTools.UpdatePrefabIfExists(
                AirportSceneBuilder.Folder + "/AirportTerminal.prefab",
                root =>
                {
                    var door = root.transform.Find("BackDoor").GetComponent<SpaceDoorway>();
                    BuilderTools.SetText(door, "destinationScene", "TownScene");
                    BuilderTools.SetText(door, "destinationDoorwayId", "AirportDoor");
                }
            );
            AirportSceneBuilder.ApplyDevelopmentNotice();
            ClearAirportSkyNotices();
            EditorBuildSettings.scenes = EditorBuildSettings
                .scenes.Where(item => !item.path.EndsWith("/AirportApproachScene.unity"))
                .ToArray();
            AssetDatabase.SaveAssets();
        }

        [MenuItem("Tools/A305/World/Clear Airport Sky Notices")]
        public static void ClearAirportSkyNotices()
        {
            BuilderTools.UpdatePrefabIfExists(
                AirportSceneBuilder.Folder + "/TownAirportTerminalBuilding.prefab",
                root => CloseFacadeGaps(root.transform)
            );
            foreach (
                string path in new[]
                {
                    TownStreamingBuilder.AuthoringScene,
                    TownStreamingBuilder.ProductionScene,
                }
            )
            {
                var scene = EditorSceneManager.OpenScene(path);
                Transform clouds = BuilderTools
                    .EnsureGroups(scene)
                    .Environment.Find("FutureDistrictClouds");
                if (clouds == null)
                    continue;
                CloseFacadeGaps(
                    BuilderTools.EnsureGroups(scene).Environment.Find("TownAirportTerminalBuilding")
                );
                foreach (TMP_Text text in clouds.GetComponentsInChildren<TMP_Text>(true))
                {
                    if (!text.text.Contains("공항"))
                        continue;
                    GameObject sign = text.transform.parent.gameObject;
                    sign.SetActive(false);
                    PrefabUtility.RecordPrefabInstancePropertyModifications(sign);
                }
                if (path == TownStreamingBuilder.ProductionScene)
                    DaylightBuilder.ConnectToScene(BuilderTools.EnsureGroups(scene));
                BuilderTools.SaveScene(scene, path);
            }
            AirportSceneBuilder.ApplyDevelopmentNotice();
        }

        /// <summary>도로·보도·주차장만 걸을 수 있게 생울타리와 보이지 않는 벽으로 통로를 닫는다.</summary>
        private static void CloseCorridor(
            Transform environment,
            Transform ground,
            Transform dressing
        )
        {
            // 숙소 앞마당 남쪽 벽은 새 보도를 가로지르므로 없애고, 서쪽 벽은 생울타리까지만 둔다.
            Transform residence = environment.Find("NpcResidence");
            Transform join = residence.Find("SouthBoundaryJoin");
            if (join != null)
                Object.DestroyImmediate(join.gameObject);
            Transform west = residence.Find("WestBoundary");
            west.position = new Vector3(-30, 3, 24);
            west.GetComponent<BoxCollider>().size = new Vector3(.5f, 6, 8.5f);

            ReplaceGroup(ground, "AccessBoundaries", out Transform walls);
            // 북쪽은 숙소 앞마당 서쪽 끝에서, 남쪽은 가게 뒷벽에서 시작해 가게 뒤편 통로까지 닫는다.
            foreach (int side in new[] { -1, 1 })
            {
                float start = side > 0 ? -30.25f : ShopBackX;
                float near = 10 + side * 10;
                float far = 10 + side * 14.2f;
                Edge(walls, dressing, new Vector2(start, near), new Vector2(-74, near));
                Edge(walls, dressing, new Vector2(-74, near), new Vector2(-74, far));
                Edge(walls, dressing, new Vector2(-74, far), new Vector2(-93, far));
            }
            // 숙소 앞마당의 서쪽·북쪽 경계는 생울타리로 보이게 하고, 북쪽은 가게 뒷벽까지 잇는다.
            Hedge(dressing, new Vector2(-30, 20), new Vector2(-30, 28));
            Edge(walls, dressing, new Vector2(-30, 28), new Vector2(ShopBackX, 28));
            // 가게 뒤편 띠는 마을 남북 끝에서 생울타리로 막고, 가게 사이 틈은 뒷벽 선의 벽으로 막는다.
            foreach (Vector2 strip in new[] { new Vector2(28, 61.2f), new Vector2(0, -24.3f) })
            {
                Wall(
                    walls,
                    new Vector2(ShopBackX - .7f, strip.x),
                    new Vector2(ShopBackX - .7f, strip.y)
                );
                Edge(
                    walls,
                    dressing,
                    new Vector2(-19.6f, strip.y),
                    new Vector2(ShopBackX, strip.y)
                );
            }
            // 터미널 정면 뒤쪽은 건물 안이므로 벽만 둔다.
            Wall(walls, new Vector2(-92.6f, -4.5f), new Vector2(-92.6f, 24.5f));
        }

        private static void Edge(Transform walls, Transform dressing, Vector2 from, Vector2 to)
        {
            Wall(walls, from, to);
            Hedge(dressing, from, to);
        }

        private static void Hedge(Transform dressing, Vector2 from, Vector2 to)
        {
            bool alongX = Mathf.Approximately(from.y, to.y);
            float length = (to - from).magnitude + 1.2f;
            Vector2 middle = (from + to) / 2;
            Part(
                "AccessHedge",
                dressing,
                new Vector3(middle.x, .9f, middle.y),
                alongX ? new Vector3(length, 1.8f, 1.2f) : new Vector3(1.2f, 1.8f, length),
                new Color(.4f, .57f, .25f),
                "grass"
            );
        }

        private static void Wall(Transform walls, Vector2 from, Vector2 to)
        {
            var wall = new GameObject("AccessBoundary").AddComponent<BoxCollider>();
            wall.transform.SetParent(walls, false);
            Vector2 middle = (from + to) / 2;
            wall.transform.position = new Vector3(middle.x, 3, middle.y);
            wall.size = new Vector3(
                Mathf.Abs(to.x - from.x) + .5f,
                6,
                Mathf.Abs(to.y - from.y) + .5f
            );
        }

        /// <summary>생울타리 너머 빈 잔디와 원경이 보이지 않게 통로와 터미널 둘레를 구름으로 두른다.</summary>
        private static void CoverWithClouds(Transform environment)
        {
            GameObject tile = AssetDatabase.LoadAssetAtPath<GameObject>(
                "Assets/Prefabs/World/CloudBoundaries/DistrictCloudTile.prefab"
            );
            ReplaceGroup(
                environment.Find("FutureDistrictClouds"),
                "WestRoadClouds",
                out Transform clouds
            );
            void Cloud(float x, float z, float yaw, bool rear = false)
            {
                Transform cloud = BuilderTools
                    .InstantiatePrefab(
                        tile,
                        clouds,
                        new Vector3(x, rear ? .7f : 0, z),
                        Quaternion.Euler(0, yaw, 0)
                    )
                    .transform;
                if (rear)
                    cloud.localScale = new Vector3(1.18f, 1.48f, 1.1f);
            }
            // 마을 서쪽 끝: 도로 남쪽과 숙소 북쪽.
            foreach (float z in new[] { -27f, -13f, 40.5f, 59f })
                Cloud(-27, z, 270);
            foreach (float z in new[] { -22f, 45f, 64f })
                Cloud(-41, z, 90, true);
            // 연결 도로 양옆과 주차장 바깥.
            foreach (int side in new[] { -1, 1 })
            {
                float yaw = side > 0 ? 0 : 180;
                Cloud(-46, 10 + side * 18.5f, yaw);
                Cloud(-62, 10 + side * 18.5f, yaw);
                Cloud(-84, 10 + side * 22.5f, yaw);
                Cloud(-102, 10 + side * 22, yaw);
                Cloud(-52, 10 + side * 32, yaw, true);
                Cloud(-78, 10 + side * 34, yaw, true);
            }
            // 터미널 뒤.
            foreach (float z in new[] { -14f, 10f, 34f })
                Cloud(-112, z, 90, true);
        }

        /// <summary>NPC 숙소 앞 도로에 세우는 개발중 안내판.</summary>
        private static void Barricade(Transform parent, Vector3 position)
        {
            Transform root = new GameObject("DevelopmentBarricade").transform;
            root.SetParent(parent, false);
            root.position = position;
            Color red = new Color(.84f, .29f, .22f);
            foreach (int side in new[] { -1, 1 })
            {
                Part(
                    "BarricadeLeg",
                    root,
                    new Vector3(0, .5f, side * 1.9f),
                    new Vector3(.2f, 1, .2f),
                    Teal,
                    "barrier"
                );
                Part(
                    "BarricadeFoot",
                    root,
                    new Vector3(0, .08f, side * 1.9f),
                    new Vector3(1.1f, .16f, .3f),
                    Teal,
                    "barrier"
                );
                Part(
                    "BarricadeStripe",
                    root,
                    new Vector3(0, 1.75f + side * .68f, 0),
                    new Vector3(.2f, .16f, 4.6f),
                    red,
                    "barrier"
                );
            }
            Part(
                "BarricadeBoard",
                root,
                new Vector3(0, 1.75f, 0),
                new Vector3(.14f, 1.5f, 4.6f),
                new Color(1, .94f, .83f),
                "barrier"
            );
            // 마을에서 걸어오는 쪽(동쪽)에서 읽힌다.
            TextMeshPro text = Sign(
                root,
                "공항 개발중",
                new Vector3(.09f, 1.75f, 0),
                270,
                7.5f,
                red
            );
            text.rectTransform.sizeDelta = new Vector2(4.4f, 1.2f);
        }

        private static TextMeshPro Sign(
            Transform parent,
            string value,
            Vector3 position,
            float yaw,
            float size,
            Color color
        )
        {
            var text = new GameObject("Sign_" + value).AddComponent<TextMeshPro>();
            text.transform.SetParent(parent, false);
            text.transform.SetLocalPositionAndRotation(position, Quaternion.Euler(0, yaw, 0));
            text.font = AssetDatabase.LoadAssetAtPath<TMP_FontAsset>(
                "Assets/Art/UI/Fonts/Jua-Regular SDF.asset"
            );
            text.text = value;
            text.fontSize = size;
            text.alignment = TextAlignmentOptions.Center;
            text.color = color;
            text.textWrappingMode = TextWrappingModes.NoWrap;
            return text;
        }

        /// <summary>상자형 외관에 띠·창살·간판·관제탑을 더해 멀리서도 공항으로 읽히게 한다.</summary>
        private static void DetailTerminal(Transform building)
        {
            ReplaceGroup(building, "TerminalDetail", out Transform detail);
            void Add(string name, Vector3 position, Vector3 size, Color color, string word) =>
                Part(name, detail, position, size, color, word);
            Color glass = new Color(.31f, .53f, .58f);
            Add("TerminalFascia", new Vector3(0, 5.4f, -.12f), new Vector3(25.2f, .5f, .3f), Teal, "wall");
            Add("TerminalSignBoard", new Vector3(0, 6.95f, .7f), new Vector3(9.4f, 1.5f, .3f), Teal, "wall");
            TextMeshPro name = Sign(detail, "AIRPORT", new Vector3(0, 6.95f, .53f), 0, 11, Cream);
            name.rectTransform.sizeDelta = new Vector2(9, 1.5f);
            foreach (int side in new[] { -1, 1 })
            {
                Add("TerminalPlinth", new Vector3(side * 7, .3f, -.2f), new Vector3(10.2f, .6f, .2f), Teal, "wall");
                foreach (float offset in new[] { -1.7f, 0, 1.7f })
                    Add(
                        "TerminalMullion",
                        new Vector3(side * 8 + offset, 2.8f, -.28f),
                        new Vector3(.12f, 3.8f, .08f),
                        Cream,
                        "window"
                    );
                Add("TerminalTransom", new Vector3(side * 8, 3.6f, -.28f), new Vector3(6.8f, .12f, .08f), Cream, "window");
            }
            Add("TowerShaft", new Vector3(8.5f, 7, 9), new Vector3(3.2f, 14, 3.2f), Cream, "wall");
            Add("TowerBand", new Vector3(8.5f, 13.6f, 9), new Vector3(3.8f, .5f, 3.8f), Teal, "wall");
            Add("TowerCab", new Vector3(8.5f, 15.1f, 9), new Vector3(5, 2.5f, 5), glass, "window");
            Add("TowerRoof", new Vector3(8.5f, 16.55f, 9), new Vector3(5.8f, .4f, 5.8f), Teal, "ceiling");
        }

        private static void CloseFacadeGaps(Transform building)
        {
            if (building == null)
                return;
            foreach (Transform part in building)
            {
                if (part.name != "TerminalFront")
                    continue;
                Vector3 position = part.localPosition;
                position.x = Mathf.Sign(position.x) * 7;
                part.localPosition = position;
                part.localScale = new Vector3(10, 5.6f, .3f);
                PrefabUtility.RecordPrefabInstancePropertyModifications(part);
            }
        }

        private static void OpenBoundary(Transform boundary)
        {
            BoxCollider original = boundary.GetComponent<BoxCollider>();
            float centerZ = boundary.TransformPoint(original.center).z;
            float halfLength = original.size.z * Mathf.Abs(boundary.lossyScale.z) * .5f;
            float minimumZ = centerZ - halfLength;
            float maximumZ = centerZ + halfLength;
            foreach (BoxCollider collider in boundary.GetComponents<BoxCollider>())
            {
                collider.enabled = false;
                PrefabUtility.RecordPrefabInstancePropertyModifications(collider);
            }
            ReplaceGroup(boundary, "AirportRoadOpening", out Transform split);
            // 숙소 앞마당을 위해 기존 경계가 끝나는 곳은 유지하고 공항 도로 폭만 연다.
            foreach (
                Vector2 section in new[]
                {
                    // 남쪽은 생울타리 선까지 열어 잔디 띠와 마을 포장이 이어지게 한다.
                    new Vector2(minimumZ, Mathf.Min(.25f, maximumZ)),
                    new Vector2(Mathf.Max(15, minimumZ), maximumZ),
                }
            )
            {
                if (section.y <= section.x)
                    continue;
                var collider = new GameObject("BoundarySection").AddComponent<BoxCollider>();
                collider.transform.SetParent(split, false);
                collider.center = boundary.InverseTransformPoint(
                    new Vector3(
                        boundary.position.x,
                        boundary.position.y,
                        (section.x + section.y) / 2
                    )
                );
                collider.size = new Vector3(
                    original.size.x,
                    original.size.y,
                    (section.y - section.x) / Mathf.Abs(boundary.lossyScale.z)
                );
            }
        }

        [MenuItem("Tools/A305/World/Repair Airport Road Boundary Opening")]
        public static void RepairBoundaryOpening()
        {
            foreach (
                string path in new[]
                {
                    TownStreamingBuilder.AuthoringScene,
                    TownStreamingBuilder.ProductionScene,
                }
            )
            {
                var scene = EditorSceneManager.OpenScene(path);
                Transform boundary = BuilderTools
                    .EnsureGroups(scene)
                    .Environment.GetComponentsInChildren<Transform>(true)
                    .First(item => item.name == "SideBoundary" && item.position.x < 0);
                OpenBoundary(boundary);
                BuilderTools.SaveScene(scene, path);
            }
        }

        private static GameObject Terminal()
        {
            var root = new GameObject("TownAirportTerminalBuilding");
            Transform p = root.transform;
            Part(
                "TerminalRoof",
                p,
                new Vector3(0, 5.9f, 6),
                new Vector3(25, .5f, 13),
                Cream,
                "ceiling"
            );
            Part(
                "TerminalRear",
                p,
                new Vector3(0, 2.8f, 12),
                new Vector3(24, 5.6f, .3f),
                Cream,
                "wall"
            );
            foreach (int side in new[] { -1, 1 })
            {
                Part(
                    "TerminalFront",
                    p,
                    new Vector3(side * 7, 2.8f, 0),
                    new Vector3(10, 5.6f, .3f),
                    Cream,
                    "wall"
                );
                Part(
                    "TerminalWindow",
                    p,
                    new Vector3(side * 8, 2.8f, -.2f),
                    new Vector3(6.8f, 3.8f, .12f),
                    new Color(.31f, .53f, .58f),
                    "window"
                );
                Part(
                    "TerminalSide",
                    p,
                    new Vector3(side * 12, 2.8f, 6),
                    new Vector3(.3f, 5.6f, 12),
                    Cream,
                    "wall"
                );
                Part(
                    "TerminalJamb",
                    p,
                    new Vector3(side * 2.6f, 1.5f, 0),
                    new Vector3(.3f, 3, .5f),
                    Teal,
                    "door"
                );
                Part(
                    "TerminalDoorGlass",
                    p,
                    new Vector3(side * 1.2f, 1.4f, .05f),
                    new Vector3(2.25f, 2.8f, .1f),
                    new Color(.35f, .57f, .6f),
                    "door"
                );
            }
            Part(
                "TerminalHeader",
                p,
                new Vector3(0, 4.4f, 0),
                new Vector3(8, 2.8f, .3f),
                Cream,
                "wall"
            );
            Part(
                "TerminalCanopy",
                p,
                new Vector3(0, 3, -1.4f),
                new Vector3(8, .3f, 3),
                Teal,
                "ceiling"
            );
            Instance(
                AirportSceneBuilder.Folder + "/DevelopmentNotice.prefab",
                p,
                new Vector3(0, 4.2f, -.35f)
            );
            return root;
        }

        private static void ReplaceGroup(Transform parent, string name, out Transform group)
        {
            Transform previous = parent.Find(name);
            if (previous != null)
                Object.DestroyImmediate(previous.gameObject);
            group = new GameObject(name).transform;
            group.SetParent(parent, false);
        }

        private static void Instance(string path, Transform parent, Vector3 position) =>
            BuilderTools.InstantiatePrefab(
                AssetDatabase.LoadAssetAtPath<GameObject>(path),
                parent,
                position,
                Quaternion.identity
            );
    }
}
