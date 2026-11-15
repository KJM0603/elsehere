using System.Linq;
using A305.EditorTools.Common;
using A305.EditorTools.ObjectHover;
using A305.Mission;
using A305.ObjectHover;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace A305.EditorTools.World
{
    public static class AirportInteriorFinishBuilder
    {
        private const string Folder = AirportSceneBuilder.Folder;
        private static readonly Color Cream = new Color(.88f, .85f, .75f);
        private static readonly Color Teal = new Color(.12f, .28f, .31f);

        [MenuItem("Tools/A305/World/Open Town Airport Entrance")]
        public static void OpenTownEntrance()
        {
            if (!BuilderTools.CanBuild())
                return;
            var scene = EditorSceneManager.OpenScene(TownStreamingBuilder.AuthoringScene);
            Transform boundary = scene
                .GetRootGameObjects()
                .SelectMany(root => root.GetComponentsInChildren<Transform>())
                .First(item => item.name == "CrossStreetEnd14m" && item.position.x < 0);
            foreach (BoxCollider collider in boundary.GetComponents<BoxCollider>())
            {
                collider.enabled = false;
                PrefabUtility.RecordPrefabInstancePropertyModifications(collider);
            }
            foreach (Transform child in boundary)
                if (child.name == "GardenWall" || child.name == "Hedge")
                {
                    child.gameObject.SetActive(false);
                    PrefabUtility.RecordPrefabInstancePropertyModifications(child.gameObject);
                }
            Transform old = boundary.Find("AirportEntranceFinish");
            if (old != null)
                Object.DestroyImmediate(old.gameObject);
            Transform entrance = new GameObject("AirportEntranceFinish").transform;
            entrance.SetParent(boundary, false);
            foreach (int side in new[] { -1, 1 })
            {
                Part(
                    "EntrancePlanter",
                    entrance,
                    new Vector3(side * 4.4f, .45f, 0),
                    new Vector3(5.2f, .9f, .6f),
                    Cream,
                    "wall"
                );
                Part(
                    "EntranceHedge",
                    entrance,
                    new Vector3(side * 4.4f, 1.2f, .4f),
                    new Vector3(5.2f, 1.5f, 1.4f),
                    new Color(.42f, .58f, .25f),
                    "grass"
                );
                Part(
                    "EntrancePost",
                    entrance,
                    new Vector3(side * 1.72f, 1.5f, 0),
                    new Vector3(.25f, 3, .4f),
                    Teal,
                    "door"
                );
            }
            Part(
                "EntranceHeader",
                entrance,
                new Vector3(0, 3, 0),
                new Vector3(3.7f, .3f, .4f),
                Cream,
                "door"
            );
            ObjectWordRegistration.PrepareSource();
            BuilderTools.SaveScene(scene, TownStreamingBuilder.AuthoringScene);
            TownStreamingBuilder.Build();
            AirportSceneBuilder.ApplyDevelopmentNotice();
        }

        [MenuItem("Tools/A305/World/Finish Airport Interior Architecture")]
        public static void Build()
        {
            if (!BuilderTools.CanBuild())
                return;
            foreach (
                string room in new[]
                {
                    "AirportTerminal",
                    "AirportSecurity",
                    "AirportGateLounge",
                    "AirportConcourse",
                }
            )
                BuilderTools.UpdatePrefabIfExists(Folder + "/" + room + ".prefab", Finish);
            foreach (
                string room in new[]
                {
                    "AirportTerminal",
                    "AirportSecurity",
                    "AirportGateLounge",
                    "AirportConcourse",
                }
            )
            {
                string path = AirportSceneBuilder.Scenes + "/" + room + "Scene.unity";
                ObjectWordRegistration.PrepareSource();
                var scene = EditorSceneManager.OpenScene(path);
                var groups = BuilderTools.EnsureGroups(scene);
                Transform roomRoot = groups.Environment.GetChild(0);
                float width = roomRoot.Find("Floor").localScale.x;
                Transform notice = groups.Environment.Find("DevelopmentNotice");
                if (notice != null)
                {
                    notice.localPosition = new Vector3(width / 2 - .22f, 2.5f, 4);
                    notice.localRotation = Quaternion.Euler(0, 90, 0);
                    PrefabUtility.RecordPrefabInstancePropertyModifications(notice);
                }
                var mission = BuilderTools.FindSingleInScene<FirstDayMissionController>(scene);
                if (mission != null)
                    mission.enabled = false;
                var missionView = BuilderTools.FindSingleInScene<FirstDayMissionView>(scene);
                if (missionView != null)
                    missionView.gameObject.SetActive(false);
                BuilderTools.SaveScene(scene, path);
            }
            AssetDatabase.SaveAssets();
        }

        private static void Finish(GameObject root)
        {
            Transform old = root.transform.Find("ArchitectureFinish");
            if (old != null)
                Object.DestroyImmediate(old.gameObject);
            Transform finish = new GameObject("ArchitectureFinish").transform;
            finish.SetParent(root.transform, false);
            Transform floor = root.transform.Find("Floor");
            float width = floor.localScale.x;
            float depth = floor.localScale.z;
            foreach (float end in new[] { 0f, depth })
            {
                float direction = end == 0 ? -1 : 1;
                Transform vestibule = new GameObject(
                    end == 0 ? "EntranceVestibule" : "ExitVestibule"
                ).transform;
                vestibule.SetParent(finish, false);
                Part(
                    "DoorHeader",
                    vestibule,
                    new Vector3(0, 3.35f, end),
                    new Vector3(3.4f, 1.7f, .32f),
                    Cream,
                    "wall"
                );
                Part(
                    "DoorLintel",
                    vestibule,
                    new Vector3(0, 2.55f, end),
                    new Vector3(3.5f, .2f, .4f),
                    Teal,
                    "door"
                );
                foreach (int side in new[] { -1, 1 })
                {
                    Part(
                        "DoorJamb",
                        vestibule,
                        new Vector3(side * 1.59f, 1.25f, end),
                        new Vector3(.18f, 2.5f, .4f),
                        Teal,
                        "door"
                    );
                    Part(
                        "VestibuleWall",
                        vestibule,
                        new Vector3(side * 1.75f, 1.7f, end + direction * 2),
                        new Vector3(.3f, 3.4f, 4),
                        Cream,
                        "wall"
                    );
                }
                Part(
                    "VestibuleFloor",
                    vestibule,
                    new Vector3(0, -.1f, end + direction * 2),
                    new Vector3(3.8f, .2f, 4),
                    Cream,
                    "floor"
                );
                Part(
                    "VestibuleCeiling",
                    vestibule,
                    new Vector3(0, 3.4f, end + direction * 2),
                    new Vector3(3.8f, .2f, 4),
                    Cream,
                    "ceiling"
                );
                Part(
                    "VestibuleEnd",
                    vestibule,
                    new Vector3(0, 1.7f, end + direction * 4),
                    new Vector3(3.8f, 3.4f, .2f),
                    Cream,
                    "wall"
                );
                Part(
                    "DoorPanel",
                    vestibule,
                    new Vector3(0, 1.25f, end + direction * 3.84f),
                    new Vector3(2.4f, 2.5f, .1f),
                    Teal,
                    "door"
                );
                foreach (int side in new[] { -1, 1 })
                    Part(
                        "DoorWindow",
                        vestibule,
                        new Vector3(side * .57f, 1.65f, end + direction * 3.75f),
                        new Vector3(.93f, 1.25f, .08f),
                        new Color(.44f, .64f, .68f),
                        "window"
                    );
            }
            foreach (int side in new[] { -1, 1 })
            {
                Part(
                    "WallBaseTrim",
                    finish,
                    new Vector3(side * (width / 2 - .12f), .14f, depth / 2),
                    new Vector3(.15f, .28f, depth),
                    Teal,
                    "wall"
                );
                Part(
                    "CeilingCornice",
                    finish,
                    new Vector3(side * (width / 2 - .15f), 3.96f, depth / 2),
                    new Vector3(.35f, .3f, depth),
                    Cream,
                    "ceiling"
                );
                Exterior(finish, side, width, depth);
            }
            for (float z = 3; z < depth; z += 6)
                Part(
                    "CeilingBeam",
                    finish,
                    new Vector3(0, 3.96f, z),
                    new Vector3(width, .28f, .23f),
                    Cream,
                    "ceiling"
                );
            if (root.name == "AirportSecurity")
                FinishSecurity(root.transform, finish);
            if (root.name == "AirportTerminal")
            {
                for (int i = 0; i < 2; i++)
                {
                    Part(
                        "CounterBackdrop",
                        finish,
                        new Vector3(-8 + i * 4, 1.4f, 13.2f),
                        new Vector3(3.5f, 2.8f, .22f),
                        Teal,
                        "wall"
                    );
                    Queue(finish, -8 + i * 4, 8.3f, 2.6f);
                }
            }
        }

        private static void FinishSecurity(Transform room, Transform finish)
        {
            foreach (
                Transform child in room.Cast<Transform>()
                    .Where(item =>
                        item.name == "LowerWall" && Mathf.Abs(item.localPosition.z - 4.5f) < .1f
                    )
                    .ToArray()
            )
                child.gameObject.SetActive(false);
            Queue(finish, 2, 4.5f, 3);
            Part(
                "TrayTable",
                finish,
                new Vector3(-2, .7f, 4.8f),
                new Vector3(2, .15f, 1.1f),
                Cream,
                "table"
            );
            foreach (int side in new[] { -1, 1 })
                Part(
                    "TrayTableLeg",
                    finish,
                    new Vector3(-2 + side * .8f, .35f, 4.8f),
                    new Vector3(.12f, .7f, .8f),
                    Teal,
                    "table"
                );
            for (int i = 0; i < 3; i++)
                Part(
                    "InspectionTray",
                    finish,
                    new Vector3(-2 + (i - 1) * .55f, .83f, 4.8f),
                    new Vector3(.48f, .1f, .65f),
                    new Color(.35f, .49f, .53f),
                    "tray"
                );
        }

        private static void Queue(Transform parent, float x, float z, float length)
        {
            foreach (int side in new[] { -1, 1 })
            {
                foreach (float end in new[] { -.5f, .5f })
                {
                    Part(
                        "QueuePost",
                        parent,
                        new Vector3(x + side * 1.1f, .48f, z + end * length),
                        new Vector3(.1f, .96f, .1f),
                        Teal,
                        "barrier"
                    );
                    Part(
                        "QueuePostBase",
                        parent,
                        new Vector3(x + side * 1.1f, .04f, z + end * length),
                        new Vector3(.4f, .08f, .4f),
                        Teal,
                        "barrier"
                    );
                }
                Part(
                    "QueueBelt",
                    parent,
                    new Vector3(x + side * 1.1f, .85f, z),
                    new Vector3(.055f, .12f, length),
                    new Color(.62f, .32f, .2f),
                    "barrier"
                );
            }
        }

        private static void Exterior(Transform parent, int side, float width, float depth)
        {
            float center = side * (width / 2 + 18);
            Part(
                "AirfieldGrass",
                parent,
                new Vector3(center, -.2f, depth / 2),
                new Vector3(36, .2f, depth + 35),
                new Color(.42f, .55f, .31f),
                "grass"
            );
            Part(
                "Taxiway",
                parent,
                new Vector3(side * (width / 2 + 9), -.08f, depth / 2),
                new Vector3(9, .1f, depth + 35),
                new Color(.35f, .4f, .43f),
                "road"
            );
            Part(
                "TaxiwayLine",
                parent,
                new Vector3(side * (width / 2 + 9), -.015f, depth / 2),
                new Vector3(.13f, .015f, depth + 30),
                new Color(.95f, .75f, .22f),
                "road"
            );
            for (int i = 0; i < 3; i++)
            {
                Part(
                    "DistantHangar",
                    parent,
                    new Vector3(side * (width / 2 + 29), 2, -8 + i * 15),
                    new Vector3(8, 4, 9),
                    new Color(.57f, .65f, .64f),
                    "building"
                );
                Part(
                    "HangarDoor",
                    parent,
                    new Vector3(side * (width / 2 + 24.94f), 1.5f, -8 + i * 15),
                    new Vector3(.1f, 3, 6.5f),
                    Teal,
                    "door"
                );
                Part(
                    "HangarRoof",
                    parent,
                    new Vector3(side * (width / 2 + 29), 4.1f, -8 + i * 15),
                    new Vector3(8.4f, .25f, 9.4f),
                    Cream,
                    "ceiling"
                );
            }
        }

        private static void Part(
            string name,
            Transform parent,
            Vector3 position,
            Vector3 size,
            Color color,
            string word
        )
        {
            string path = Folder + "/Modules/Finished" + name + ".prefab";
            GameObject prefab = BuilderTools.CreatePrefabIfMissing(
                path,
                () =>
                {
                    string materialPath = AirportSceneBuilder.Art + "/Finish" + name + ".mat";
                    Material material = AssetDatabase.LoadAssetAtPath<Material>(materialPath);
                    if (material == null)
                    {
                        material = new Material(Shader.Find("Universal Render Pipeline/Lit"))
                        {
                            color = color,
                            enableInstancing = true,
                        };
                        material.SetFloat("_Smoothness", .12f);
                        AssetDatabase.CreateAsset(material, materialPath);
                    }
                    Transform part = MainstreetArtKit.Block(
                        name,
                        null,
                        Vector3.zero,
                        Vector3.one,
                        material,
                        .025f
                    );
                    var definition =
                        word == "grass" || word == "barrier" || word == "tray" || word == "building"
                            ? null
                            : ObjectWordAuthoring.LoadWord(word);
                    if (definition == null)
                        definition = ObjectWordAuthoring.FindOrCreateWord(
                            word,
                            word,
                            word == "tray" ? "물건을 올려놓는 쟁반"
                                : word == "barrier" ? "통행을 제한하는 차단 시설"
                                : word == "grass" ? "땅에 자라는 풀"
                                : "건물",
                            "Look at the " + word + ".",
                            "이 사물을 보세요."
                        );
                    BuilderTools.SetReference(
                        part.gameObject.AddComponent<HoverableObject>(),
                        "word",
                        definition
                    );
                    return part.gameObject;
                }
            );
            BuilderTools.UpdatePrefabIfExists(
                path,
                root => BuilderTools.GetOrAddComponent<BoxCollider>(root)
            );
            var instance = BuilderTools.InstantiatePrefab(
                prefab,
                parent,
                position,
                Quaternion.identity
            );
            instance.transform.localScale = size;
        }
    }
}
