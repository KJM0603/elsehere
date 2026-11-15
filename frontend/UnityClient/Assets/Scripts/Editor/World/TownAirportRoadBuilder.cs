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
                bool oldEntrance = item.name == "CrossStreetEnd14m" && item.position.x < 0;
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
                new Vector3(-60, -.23f, 10),
                new Vector3(100, .3f, 60),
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
                    Part(
                        "AccessHedge",
                        dressing,
                        new Vector3(x, .8f, 10 + side * 10),
                        new Vector3(9, 1.6f, 1.2f),
                        new Color(.4f, .57f, .25f),
                        "grass"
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
                    new Vector2(minimumZ, Mathf.Min(5, maximumZ)),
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
