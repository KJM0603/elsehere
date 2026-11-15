using System.IO;
using System.Linq;
using A305.EditorTools.Common;
using A305.EditorTools.ObjectHover;
using A305.EditorTools.Weather;
using A305.Npc;
using A305.ObjectHover;
using A305.Player;
using A305.World;
using TMPro;
using UnityEditor;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace A305.EditorTools.World
{
    public static class AirportSceneBuilder
    {
        public const string Art = "Assets/Art/World/Airport";
        public const string Folder = "Assets/Prefabs/World/Airport";
        public const string Scenes = "Assets/Scenes/Production";
        private static readonly string[] Rooms =
        {
            "AirportTerminal",
            "AirportSecurity",
            "AirportGateLounge",
            "AirportConcourse",
            "AircraftCabin",
        };

        [MenuItem("Tools/A305/World/Build Regional Airport")]
        public static void Build()
        {
            if (!BuilderTools.CanBuild())
                return;
            UnityEditor.SceneManagement.EditorSceneManager.OpenScene(
                TownProductionBuilder.ScenePath
            );
            Material sky = RenderSettings.skybox;
            foreach (string file in Directory.GetFiles(Art, "*.fbx"))
                Prepare(file.Replace('\\', '/'));
            BuilderTools.UpdatePrefabIfExists(
                Folder + "/AirportSecurityGate.prefab",
                ConfigureSecurityOpening
            );
            foreach (string name in Rooms)
            {
                string path = Scenes + "/" + name + "Scene.unity";
                if (AssetDatabase.LoadAssetAtPath<SceneAsset>(path))
                    continue;
                var groups = BuilderTools.NewSceneWithGroups();
                var environment = BuilderTools.CreatePrefabIfMissing(
                    Folder + "/" + name + ".prefab",
                    () => Room(name)
                );
                BuilderTools.InstantiatePrefab(
                    environment,
                    groups.Environment,
                    Vector3.zero,
                    Quaternion.identity
                );
                ObjectWordRegistration.PrepareSource();
                SpaceSceneSetup.Apply(groups.Scene);
                FirstDayShopBuilder.UseInteriorCamera(groups.Scene);
                var player = BuilderTools.FindSingleInScene<PlayerMover>(groups.Scene);
                player.transform.SetPositionAndRotation(
                    new Vector3(0, .1f, 2),
                    Quaternion.identity
                );
                RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Flat;
                RenderSettings.ambientLight = new Color(.45f, .48f, .49f);
                RenderSettings.skybox = sky;
                BuilderTools.SaveScene(groups.Scene, path);
                BuilderTools.AddToSceneList(path);
            }
            BuilderTools.UpdatePrefabIfExists(
                Folder + "/AirportApproach.prefab",
                AddTerminalFacade
            );
            foreach (string room in Rooms.Where(name => name != "AirportApproach"))
                BuilderTools.UpdatePrefabIfExists(Folder + "/" + room + ".prefab", FinishInterior);
            foreach (string guid in AssetDatabase.FindAssets("t:Material", new[] { Art }))
            {
                string materialPath = AssetDatabase.GUIDToAssetPath(guid);
                if (!materialPath.Contains("FloorTile"))
                    continue;
                var material = AssetDatabase.LoadAssetAtPath<Material>(materialPath);
                Color color = material.color;
                color.a = 1;
                material.color = color;
                material.SetFloat("_Surface", 0);
                material.SetFloat("_SrcBlend", 1);
                material.SetFloat("_DstBlend", 0);
                material.SetFloat("_ZWrite", 1);
                material.DisableKeyword("_SURFACE_TYPE_TRANSPARENT");
                material.renderQueue = 2000;
                material.enableInstancing = true;
                EditorUtility.SetDirty(material);
            }
            ConnectAirportDoors();
            ConnectTown();
            AssetDatabase.SaveAssets();
        }

        [MenuItem("Tools/A305/World/Rebuild Airport Terminal Flow")]
        public static void RebuildTerminalFlow()
        {
            if (!BuilderTools.CanBuild())
                return;
            // 사용자가 요청한 수속·검색·대기 공간만 재배치한다. 접근로·유리 통로·기내 디자인은 보존한다.
            foreach (
                string name in new[] { "AirportTerminal", "AirportSecurity", "AirportGateLounge" }
            )
                BuilderTools.SavePrefab(Room(name), Folder + "/" + name + ".prefab");
            Build();
            var terminal = UnityEditor.SceneManagement.EditorSceneManager.OpenScene(
                Scenes + "/AirportTerminalScene.unity"
            );
            Transform fixtures = BuilderTools
                .EnsureGroups(terminal)
                .Lighting.Find("AirportFixtures");
            if (fixtures != null)
                UnityEngine.Object.DestroyImmediate(fixtures.gameObject);
            BuilderTools.SaveScene(terminal, Scenes + "/AirportTerminalScene.unity");
            ApplyLighting();
        }

        private static void ConnectAirportDoors()
        {
            for (int index = 0; index < Rooms.Length; index++)
            {
                int order = index;
                BuilderTools.UpdatePrefabIfExists(
                    Folder + "/" + Rooms[index] + ".prefab",
                    root =>
                    {
                        BuilderTools.SetText(
                            root.transform.Find("BackDoor").GetComponent<SpaceDoorway>(),
                            "destinationScene",
                            order == 0 ? "TownScene" : Rooms[order - 1] + "Scene"
                        );
                        if (order < Rooms.Length - 1)
                            BuilderTools.SetText(
                                root.transform.Find("NextDoor").GetComponent<SpaceDoorway>(),
                                "destinationScene",
                                Rooms[order + 1] + "Scene"
                            );
                    }
                );
            }
        }

        private static void ConfigureSecurityOpening(GameObject root)
        {
            if (root.transform.Find("SecurityPosts") != null)
                return;
            BoxCollider original = root.GetComponents<BoxCollider>()
                .First(collider => !collider.isTrigger);
            var bounds = new Bounds(original.center, original.size);
            UnityEngine.Object.DestroyImmediate(original);
            var posts = new GameObject("SecurityPosts").transform;
            posts.SetParent(root.transform, false);
            foreach (int side in new[] { -1, 1 })
            {
                var post = new GameObject(
                    side < 0 ? "LeftPost" : "RightPost"
                ).AddComponent<BoxCollider>();
                post.transform.SetParent(posts, false);
                post.center = bounds.center + Vector3.right * side * (bounds.extents.x - .06f);
                post.size = new Vector3(.12f, bounds.size.y, bounds.size.z);
            }
            var top = new GameObject("TopRail").AddComponent<BoxCollider>();
            top.transform.SetParent(posts, false);
            top.center = new Vector3(bounds.center.x, bounds.max.y - .06f, bounds.center.z);
            top.size = new Vector3(bounds.size.x, .12f, bounds.size.z);
        }

        private static void FinishInterior(GameObject root)
        {
            foreach (TMP_Text sign in root.GetComponentsInChildren<TMP_Text>(true))
                if (sign.text == "GATES 1-3")
                    sign.text = "GATES 1-2";
            if (root.transform.Find("FloorTiles") != null)
                return;
            Transform floor = root.transform.Find("Floor");
            float width = floor.localScale.x;
            float depth = floor.localScale.z;
            bool cabin = root.name == "AircraftCabin";
            var tiles = new GameObject("FloorTiles").transform;
            tiles.SetParent(root.transform, false);
            for (int column = 0; column < Mathf.CeilToInt(width / 3); column++)
            for (int row = 0; row < Mathf.CeilToInt(depth / 3); row++)
            {
                string style = cabin ? "Cabin" : "Terminal";
                bool alternate = (column + row) % 2 == 0;
                string name = style + "FloorTile" + (alternate ? "A" : "B");
                var prefab = BuilderTools.CreatePrefabIfMissing(
                    Folder + "/Modules/" + name + ".prefab",
                    () =>
                    {
                        var tile = GameObject.CreatePrimitive(PrimitiveType.Cube);
                        tile.name = name;
                        tile.layer = LayerMask.NameToLayer("Ignore Raycast");
                        UnityEngine.Object.DestroyImmediate(tile.GetComponent<Collider>());
                        var renderer = tile.GetComponent<Renderer>();
                        renderer.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
                        Color color = cabin
                            ? new Color(.5f, .54f, .55f)
                            : new Color(.56f, .64f, .62f);
                        renderer.sharedMaterial = Paint(
                            name,
                            alternate
                                ? new Color(color.r * .96f, color.g * .96f, color.b * .96f)
                                : color
                        );
                        return tile;
                    }
                );
                float tileWidth = Mathf.Min(3, width - column * 3);
                float tileDepth = Mathf.Min(3, depth - row * 3);
                var instance = BuilderTools.InstantiatePrefab(
                    prefab,
                    tiles,
                    new Vector3(
                        -width / 2 + column * 3 + tileWidth / 2,
                        .01f,
                        row * 3 + tileDepth / 2
                    ),
                    Quaternion.identity
                );
                instance.transform.localScale = new Vector3(
                    tileWidth - .025f,
                    .015f,
                    tileDepth - .025f
                );
            }
            foreach (Transform child in root.transform)
                if (child.name == "AirportCheckInKiosk" || child.name == "FlightAttendant")
                    child.localRotation = Quaternion.Euler(0, 180, 0);
            if (cabin)
                Block(
                    "CabinWall",
                    root.transform,
                    new Vector3(0, 1.35f, depth),
                    new Vector3(width, 2.7f, .15f),
                    new Color(.92f, .89f, .81f)
                );
        }

        [MenuItem("Tools/A305/World/Apply Airport Lighting")]
        public static void ApplyLighting()
        {
            foreach (string name in Rooms)
            {
                string path = Scenes + "/" + name + "Scene.unity";
                var scene = UnityEditor.SceneManagement.EditorSceneManager.OpenScene(path);
                var duplicate = scene
                    .GetRootGameObjects()
                    .SelectMany(root => root.GetComponentsInChildren<Light>(true))
                    .FirstOrDefault(light => light.name == "AirportSun");
                if (duplicate != null)
                    UnityEngine.Object.DestroyImmediate(duplicate.gameObject);
                RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Flat;
                RenderSettings.ambientLight = new Color(.65f, .68f, .66f);
                var groups = BuilderTools.EnsureGroups(scene);
                if (name != "AirportApproach" && groups.Lighting.Find("AirportFixtures") == null)
                {
                    var fixtures = new GameObject("AirportFixtures").transform;
                    fixtures.SetParent(groups.Lighting, false);
                    GameObject prefab = CeilingFixture();
                    Transform floor = groups
                        .Environment.GetComponentsInChildren<Transform>()
                        .First(item => item.name == "Floor");
                    float width = floor.localScale.x;
                    float depth = floor.localScale.z;
                    bool cabin = name == "AircraftCabin";
                    int rows = Mathf.CeilToInt(depth / 10f);
                    for (int row = 0; row < rows; row++)
                        foreach (
                            float across in width >= 18
                                ? new[] { -width / 4, width / 4 }
                                : new[] { 0f }
                        )
                        {
                            var instance = BuilderTools.InstantiatePrefab(
                                prefab,
                                fixtures,
                                new Vector3(
                                    across,
                                    cabin ? 2.62f : 4.02f,
                                    depth * (row + .5f) / rows
                                ),
                                Quaternion.identity
                            );
                            var light = instance.GetComponentInChildren<Light>();
                            light.intensity = cabin ? 2.3f : 4;
                            light.range = cabin ? 8 : 14;
                            PrefabUtility.RecordPrefabInstancePropertyModifications(light);
                        }
                }
                DaylightBuilder.ConnectToScene(groups);
                BuilderTools.SaveScene(scene, path);
            }
        }

        private static GameObject CeilingFixture() =>
            BuilderTools.CreatePrefabIfMissing(
                Folder + "/AirportCeilingFixture.prefab",
                () =>
                {
                    var root = new GameObject("AirportCeilingFixture");
                    var panel = GameObject.CreatePrimitive(PrimitiveType.Cube);
                    panel.name = "LightPanel";
                    panel.transform.SetParent(root.transform, false);
                    panel.transform.localScale = new Vector3(2, .06f, .6f);
                    panel.GetComponent<Renderer>().sharedMaterial =
                        AssetDatabase.LoadAssetAtPath<Material>(
                            "Assets/Art/World/TownStorefronts/CeilingLightPanel.mat"
                        );
                    UnityEngine.Object.DestroyImmediate(panel.GetComponent<Collider>());
                    var light = new GameObject("CeilingLamp").AddComponent<Light>();
                    light.transform.SetParent(root.transform, false);
                    light.transform.localPosition = Vector3.down * .4f;
                    light.type = LightType.Point;
                    light.color = new Color(1, .94f, .84f);
                    light.intensity = 4;
                    light.range = 14;
                    light.shadows = LightShadows.None;
                    BuilderTools.SetReference(
                        root.AddComponent<HoverableObject>(),
                        "word",
                        ObjectWordAuthoring.LoadWord("lamp")
                    );
                    return root;
                }
            );

        private static void AddTerminalFacade(GameObject root)
        {
            if (root.transform.Find("TerminalShell") != null)
                return;
            var shell = new GameObject("TerminalShell").transform;
            shell.SetParent(root.transform, false);
            Block(
                "Ceiling",
                shell,
                new Vector3(0, 6.3f, 74),
                new Vector3(25, .6f, 12),
                new Color(.95f, .91f, .8f)
            );
            foreach (int side in new[] { -1, 1 })
            {
                Block(
                    "LowerWall",
                    shell,
                    new Vector3(side * 8, 2.8f, 70),
                    new Vector3(8, 5.6f, .3f),
                    new Color(.85f, .84f, .76f)
                );
                Block(
                    "Glass",
                    shell,
                    new Vector3(side * 8, 3, 69.8f),
                    new Vector3(7, 4, .15f),
                    new Color(.54f, .79f, .88f, .15f)
                );
                Block(
                    "Apron",
                    shell,
                    new Vector3(side * 8, -.03f, 55),
                    new Vector3(7, .1f, 16),
                    new Color(.55f, .59f, .62f)
                );
            }
            Label(shell, "REGIONAL AIRPORT", new Vector3(0, 5, 69.6f));
        }

        private static void ConnectTown()
        {
            var scene = UnityEditor.SceneManagement.EditorSceneManager.OpenScene(
                TownProductionBuilder.ScenePath
            );
            var groups = BuilderTools.EnsureGroups(scene);
            if (groups.Systems.Find("AirportDoor") == null)
                Door(
                    groups.Systems,
                    "AirportDoor",
                    new Vector3(TownAirportRoadBuilder.TerminalDoorX, 1, 10),
                    "AirportTerminalScene",
                    "BackDoor",
                    Vector3.right
                );
            Transform airportDoor = groups.Systems.Find("AirportDoor");
            airportDoor.localPosition = new Vector3(TownAirportRoadBuilder.TerminalDoorX, 1, 10);
            airportDoor.GetComponent<BoxCollider>().size = new Vector3(.8f, 2, 4);
            BuilderTools.SetText(
                airportDoor.GetComponent<SpaceDoorway>(),
                "destinationScene",
                "AirportTerminalScene"
            );
            foreach (TMP_Text notice in groups.Environment.GetComponentsInChildren<TMP_Text>(true))
            {
                if (!notice.text.Contains("공항"))
                    continue;
                notice.text = "공항 개발 중";
                PrefabUtility.RecordPrefabInstancePropertyModifications(notice);
            }
            BuilderTools.SaveScene(scene, TownProductionBuilder.ScenePath);
        }

        [MenuItem("Tools/A305/World/Apply Airport Development Notice")]
        public static void ApplyDevelopmentNotice()
        {
            if (!BuilderTools.CanBuild())
                return;
            GameObject board = BuilderTools.CreatePrefabIfMissing(
                Folder + "/DevelopmentNotice.prefab",
                () =>
                {
                    var root = new GameObject("DevelopmentNotice");
                    Label(root.transform, "공항 개발 중", Vector3.zero);
                    TMP_Text text = root.GetComponentInChildren<TMP_Text>();
                    var font = AssetDatabase.LoadAssetAtPath<TMP_FontAsset>(
                        "Assets/Art/UI/Fonts/Jua-Regular SDF.asset"
                    );
                    text.font = font;
                    text.fontSize = 3;
                    return root;
                }
            );
            foreach (string room in Rooms)
            {
                string path = Scenes + "/" + room + "Scene.unity";
                var scene = UnityEditor.SceneManagement.EditorSceneManager.OpenScene(path);
                var groups = BuilderTools.EnsureGroups(scene);
                if (groups.Environment.Find("DevelopmentNotice") == null)
                    BuilderTools.InstantiatePrefab(
                        board,
                        groups.Environment,
                        new Vector3(0, room == "AircraftCabin" ? 2.2f : 3, 5),
                        Quaternion.identity
                    );
                if (room == "AirportTerminal" && groups.Characters.Find("AirportGuide") == null)
                {
                    GameObject guide = BuilderTools.InstantiatePrefab(
                        AssetDatabase.LoadAssetAtPath<GameObject>(
                            Folder + "/FlightAttendant.prefab"
                        ),
                        groups.Characters,
                        new Vector3(2, 0, 6),
                        Quaternion.Euler(0, 180, 0)
                    );
                    guide.name = "AirportGuide";
                }
                foreach (
                    Transform person in scene
                        .GetRootGameObjects()
                        .SelectMany(root => root.GetComponentsInChildren<Transform>())
                        .Where(item =>
                            item.name == "Captain"
                            || item.name == "FlightAttendant"
                            || item.name == "AirportGuide"
                        )
                )
                {
                    var npc = BuilderTools.GetOrAddComponent<AirportNoticeNpc>(person.gameObject);
                    BuilderTools.SetReference(
                        npc,
                        "player",
                        BuilderTools.FindSingleInScene<PlayerMover>(scene)
                    );
                    BuilderTools.SetReference(
                        npc,
                        "offer",
                        BuilderTools.FindSingleInScene<PasserbyOfferView>(scene)
                    );
                    BuilderTools.SetReference(
                        npc,
                        "notice",
                        BuilderTools.FindSingleInScene<HudNoticeView>(scene)
                    );
                }
                FitTwoLineNotice(BuilderTools.FindSingleInScene<HudNoticeView>(scene));
                BuilderTools.SaveScene(scene, path);
            }
            ConnectTown();
            AssetDatabase.SaveAssets();
        }

        // 공용 안내판은 한 줄 높이라 두 줄인 공항 안내가 최소 크기로 줄어든다. 공항 씬에서만 판과 글자를 키운다.
        private static void FitTwoLineNotice(HudNoticeView notice)
        {
            if (notice == null)
                return;
            var plate = (RectTransform)notice.transform.Find("Plate");
            plate.sizeDelta = new Vector2(820, 124);
            TMP_Text label = plate.Find("Label").GetComponent<TMP_Text>();
            label.fontSizeMin = 26;
            label.fontSizeMax = 32;
            PrefabUtility.RecordPrefabInstancePropertyModifications(plate);
            PrefabUtility.RecordPrefabInstancePropertyModifications(label);
        }

        private static void Prepare(string path)
        {
            string name = Path.GetFileNameWithoutExtension(path);
            var importer = (ModelImporter)AssetImporter.GetAtPath(path);
            importer.materialImportMode = ModelImporterMaterialImportMode.None;
            importer.importAnimation = false;
            importer.SaveAndReimport();
            string texture = Art + "/" + name + "_BaseColor.png";
            if (!File.Exists(texture))
                texture = Art + "/" + name + "_BaseColor.jpg";
            var textureImporter = (TextureImporter)AssetImporter.GetAtPath(texture);
            var settings = textureImporter.GetPlatformTextureSettings("WebGL");
            settings.overridden = true;
            settings.maxTextureSize = 1024;
            settings.format = TextureImporterFormat.Automatic;
            textureImporter.SetPlatformTextureSettings(settings);
            textureImporter.SaveAndReimport();
            Material material = Paint(name, Color.white);
            material.SetTexture("_BaseMap", AssetDatabase.LoadAssetAtPath<Texture2D>(texture));
            EditorUtility.SetDirty(material);
            BuilderTools.CreatePrefabIfMissing(
                Folder + "/" + name + ".prefab",
                () =>
                {
                    var root = new GameObject(name);
                    var visual = (GameObject)
                        PrefabUtility.InstantiatePrefab(
                            AssetDatabase.LoadAssetAtPath<GameObject>(path)
                        );
                    visual.name = "Visual";
                    visual.transform.SetParent(root.transform, false);
                    foreach (Renderer renderer in visual.GetComponentsInChildren<Renderer>())
                        renderer.sharedMaterials = renderer
                            .sharedMaterials.Select(_ => material)
                            .ToArray();
                    Renderer[] renderers = visual.GetComponentsInChildren<Renderer>();
                    Bounds bounds = renderers[0].bounds;
                    foreach (Renderer renderer in renderers.Skip(1))
                        bounds.Encapsulate(renderer.bounds);
                    if (name == "Captain" || name == "FlightAttendant")
                    {
                        float scale = 1.6f / bounds.size.y;
                        visual.transform.localScale *= scale;
                        visual.transform.localPosition =
                            new Vector3(-bounds.center.x, -bounds.min.y, -bounds.center.z) * scale;
                        return root;
                    }
                    var collider = root.AddComponent<BoxCollider>();
                    collider.center = bounds.center;
                    collider.size = bounds.size;
                    string[] word = Words(name);
                    if (word != null)
                    {
                        var definition = ObjectWordAuthoring.FindOrCreateWord(
                            word[0],
                            word[1],
                            word[2],
                            word[3],
                            word[4]
                        );
                        BuilderTools.SetReference(
                            root.AddComponent<HoverableObject>(),
                            "word",
                            definition
                        );
                    }
                    return root;
                }
            );
        }

        private static GameObject Room(string name)
        {
            var root = new GameObject(name);
            bool cabin = name == "AircraftCabin";
            bool approach = name == "AirportApproach";
            float width =
                cabin ? 6
                : name == "AirportConcourse" ? 7
                : name == "AirportSecurity" ? 14
                : 24;
            float depth =
                approach ? 80
                : name == "AirportTerminal" || name == "AirportSecurity" ? 18
                : name == "AirportGateLounge" ? 24
                : cabin ? 24
                : 30;
            Block(
                "Floor",
                root.transform,
                new Vector3(0, -.15f, depth / 2),
                new Vector3(width, .3f, depth),
                new Color(.84f, .83f, .75f)
            );
            if (!approach && !cabin)
            {
                foreach (int side in new[] { -1, 1 })
                    for (int section = 0; section < depth / 3; section++)
                        Block(
                            "WindowFrame",
                            root.transform,
                            new Vector3(side * width / 2, 2, section * 3 + 1.5f),
                            new Vector3(.15f, 4, .15f),
                            new Color(.2f, .34f, .4f)
                        );
                Block(
                    "Ceiling",
                    root.transform,
                    new Vector3(0, 4.2f, depth / 2),
                    new Vector3(width, .2f, depth),
                    new Color(.95f, .91f, .8f)
                );
                foreach (int side in new[] { -1, 1 })
                {
                    Block(
                        "LowerWall",
                        root.transform,
                        new Vector3(side * width / 2, .4f, depth / 2),
                        new Vector3(.15f, .8f, depth),
                        new Color(.85f, .84f, .76f)
                    );
                    Block(
                        "Glass",
                        root.transform,
                        new Vector3(side * width / 2, 2.2f, depth / 2),
                        new Vector3(.08f, 2.8f, depth),
                        new Color(.54f, .79f, .88f, .15f)
                    );
                    foreach (float end in new[] { 0f, depth })
                        Block(
                            "EndWall",
                            root.transform,
                            new Vector3(side * (width + 3) / 4, 2, end),
                            new Vector3((width - 3) / 2, 4, .15f),
                            new Color(.85f, .84f, .76f)
                        );
                }
            }
            if (name == "AirportTerminal")
                CheckInHall(root.transform);
            if (name == "AirportSecurity")
                SecurityRoom(root.transform);
            if (name == "AirportGateLounge")
                GateLounge(root.transform);
            if (name == "AirportConcourse")
            {
                Label(root.transform, "GATE 1", new Vector3(0, 3.1f, 24));
                Block(
                    "Apron",
                    root.transform,
                    new Vector3(20, -.3f, 20),
                    new Vector3(35, .2f, 50),
                    new Color(.55f, .59f, .62f)
                );
                Prop("AirportGatePodium", root.transform, new Vector3(-2, 0, 20), 1.25f);
                Prop("RegionalJet", root.transform, new Vector3(15, -.7f, 20), 5);
                for (int index = 0; index < 6; index++)
                    Prop(
                        "AirportThreeSeatBench",
                        root.transform,
                        new Vector3(-2, 0, 3 + index * 2.5f),
                        1.05f,
                        90
                    );
            }
            if (cabin)
            {
                foreach (int side in new[] { -1, 1 })
                {
                    Block(
                        "CabinWall",
                        root.transform,
                        new Vector3(side * width / 2, 1.35f, depth / 2),
                        new Vector3(.15f, 2.7f, depth),
                        new Color(.92f, .89f, .81f)
                    );
                    Block(
                        "OverheadBin",
                        root.transform,
                        new Vector3(side * 2.3f, 2.3f, depth / 2),
                        new Vector3(.8f, .5f, depth),
                        new Color(.82f, .84f, .81f)
                    );
                    for (int row = 0; row < 8; row++)
                        Block(
                            "CabinWindow",
                            root.transform,
                            new Vector3(side * 2.9f, 1.65f, 4 + row * 1.8f),
                            new Vector3(.08f, .6f, .5f),
                            new Color(.38f, .68f, .84f)
                        );
                }
                Block(
                    "Ceiling",
                    root.transform,
                    new Vector3(0, 2.75f, depth / 2),
                    new Vector3(width, .15f, depth),
                    new Color(.95f, .91f, .8f)
                );
                Prop("Captain", root.transform, new Vector3(-1.5f, 0, 20.5f), 1);
                Prop("FlightAttendant", root.transform, new Vector3(1.8f, 0, 2), 1);
                for (int row = 0; row < 8; row++)
                    foreach (int side in new[] { -1, 1 })
                        Prop(
                            "AircraftDoubleSeat",
                            root.transform,
                            new Vector3(side * 1.65f, 0, 4 + row * 1.8f),
                            1.25f
                        );
                Prop("AircraftCockpitConsole", root.transform, new Vector3(0, 0, 22), 1.2f);
                Prop("AircraftServiceCart", root.transform, new Vector3(2, 0, 1), 1.0f);
            }
            if (approach)
            {
                Label(root.transform, "ELSEHERE REGIONAL AIRPORT", new Vector3(0, 3, 70));
                Block(
                    "Road",
                    root.transform,
                    new Vector3(0, .02f, 30),
                    new Vector3(7, .05f, 60),
                    new Color(.27f, .31f, .4f)
                );
                Prop("AirportBaggageTug", root.transform, new Vector3(7, 0, 65), 1.4f);
                Prop("AirportBaggageTrailer", root.transform, new Vector3(7, 0, 61), 1.1f);
            }
            int order = System.Array.IndexOf(Rooms, name);
            Door(
                root.transform,
                "BackDoor",
                new Vector3(0, 1, .5f),
                order == 0 ? "TownScene" : Rooms[order - 1] + "Scene",
                order == 0 ? "AirportDoor" : "NextDoor",
                Vector3.forward
            );
            if (order < Rooms.Length - 1)
                Door(
                    root.transform,
                    "NextDoor",
                    new Vector3(0, 1, depth - .5f),
                    Rooms[order + 1] + "Scene",
                    "BackDoor",
                    Vector3.back
                );
            return root;
        }

        private static void CheckInHall(Transform room)
        {
            Label(room, "CHECK-IN", new Vector3(-6, 3.2f, 11));
            Label(room, "BAG DROP", new Vector3(7, 3.2f, 11));
            Label(room, "TO SECURITY", new Vector3(0, 3.2f, 17.4f));
            for (int index = 0; index < 2; index++)
            {
                Prop("AirportCheckInCounter", room, new Vector3(-8 + index * 4, 0, 11), 1.25f);
                Prop("AirportCheckInKiosk", room, new Vector3(-7 + index * 3, 0, 5), 1.5f);
            }
            Prop("AirportCheckInCounter", room, new Vector3(6, 0, 11), 1.25f);
            Block(
                "ConveyorBelt",
                room,
                new Vector3(8.5f, .55f, 12),
                new Vector3(1.2f, .3f, 5),
                new Color(.17f, .23f, .26f)
            );
            Prop("CarryOnSuitcase", room, new Vector3(8.5f, .7f, 10.5f), .65f);
            Prop("AirportLuggageCart", room, new Vector3(10, 0, 3), 1.1f);
            AddPlants(room, 10.5f, new[] { 2f, 15f });
        }

        private static void SecurityRoom(Transform room)
        {
            Label(room, "SECURITY SCREENING", new Vector3(0, 3.2f, 7));
            Label(room, "TO GATES", new Vector3(0, 3.2f, 17.4f));
            Prop("AirportBaggageScanner", room, new Vector3(-2, 0, 7), 1.6f);
            Prop("AirportSecurityGate", room, new Vector3(2, 0, 9), 2.6f);
            // 검색 구역을 옆으로 우회하지 못하도록 검색문 부분만 열어 둔다.
            Block(
                "LowerWall",
                room,
                new Vector3(-2.9f, .6f, 9),
                new Vector3(8.2f, 1.2f, .2f),
                new Color(.2f, .34f, .4f)
            );
            Block(
                "LowerWall",
                room,
                new Vector3(4.9f, .6f, 9),
                new Vector3(4.2f, 1.2f, .2f),
                new Color(.2f, .34f, .4f)
            );
            foreach (float x in new[] { .7f, 3.3f })
                Block(
                    "LowerWall",
                    room,
                    new Vector3(x, .45f, 4.5f),
                    new Vector3(.12f, .9f, 3),
                    new Color(.2f, .34f, .4f)
                );
            AddPlants(room, 5.7f, new[] { 2f, 15f });
        }

        private static void GateLounge(Transform room)
        {
            Label(room, "DEPARTURES / GATES 1-2", new Vector3(0, 3.3f, 12));
            Label(room, "GATE 1 / BOARDING", new Vector3(0, 3.1f, 23.3f));
            Label(room, "GATE 2 / CLOSED", new Vector3(8, 3.1f, 21));
            foreach (int side in new[] { -1, 1 })
            foreach (float z in new[] { 7f, 11f, 15f })
                Prop("AirportThreeSeatBench", room, new Vector3(side * 6, 0, z), 1.05f);
            Prop("AirportGatePodium", room, new Vector3(-3, 0, 20.5f), 1.25f);
            Prop("AirportGatePodium", room, new Vector3(8, 0, 20.5f), 1.25f);
            Block(
                "LowerWall",
                room,
                new Vector3(8, .6f, 22.5f),
                new Vector3(5, 1.2f, .2f),
                new Color(.2f, .34f, .4f)
            );
            Block(
                "Apron",
                room,
                new Vector3(27, -.3f, 16),
                new Vector3(30, .2f, 36),
                new Color(.55f, .59f, .62f)
            );
            Prop("RegionalJet", room, new Vector3(25, -.7f, 16), 5);
            AddPlants(room, 10.5f, new[] { 3f, 18f });
        }

        private static void AddPlants(Transform room, float across, float[] distances)
        {
            GameObject plant = AssetDatabase.LoadAssetAtPath<GameObject>(
                "Assets/Prefabs/World/TinyTreats/HousePlants/Monstera.prefab"
            );
            foreach (int side in new[] { -1, 1 })
            foreach (float z in distances)
                BuilderTools.InstantiatePrefab(
                    plant,
                    room,
                    new Vector3(side * across, 0, z),
                    Quaternion.identity
                );
        }

        private static void Label(Transform parent, string text, Vector3 position)
        {
            var sign = new GameObject("Sign_" + text).AddComponent<TextMeshPro>();
            sign.transform.SetParent(parent, false);
            sign.transform.localPosition = position;
            sign.text = text;
            sign.fontSize = 4;
            sign.fontStyle = FontStyles.Bold;
            sign.alignment = TextAlignmentOptions.Center;
            sign.color = new Color(1, .96f, .83f);
            sign.textWrappingMode = TextWrappingModes.NoWrap;
            float width = Mathf.Max(3, sign.GetPreferredValues(text).x + .8f);
            sign.rectTransform.sizeDelta = new Vector2(width - .4f, .9f);
            Block(
                "AirportSignBoard",
                parent,
                position + Vector3.forward * .07f,
                new Vector3(width, .9f, .1f),
                new Color(.12f, .26f, .32f)
            );
        }

        private static void Door(
            Transform parent,
            string name,
            Vector3 position,
            string destination,
            string arrivalId,
            Vector3 facing
        )
        {
            var root = new GameObject(name);
            root.transform.SetParent(parent, false);
            root.transform.localPosition = position;
            var trigger = root.AddComponent<BoxCollider>();
            trigger.isTrigger = true;
            trigger.size =
                Mathf.Abs(facing.x) > .5f ? new Vector3(.8f, 2, 2.5f) : new Vector3(2.5f, 2, .8f);
            var arrival = new GameObject("ArrivalPoint").transform;
            arrival.SetParent(root.transform, false);
            arrival.localPosition = facing * 2.5f - Vector3.up;
            arrival.localRotation = Quaternion.LookRotation(facing);
            var doorway = root.AddComponent<SpaceDoorway>();
            BuilderTools.SetText(doorway, "doorwayId", name);
            BuilderTools.SetText(doorway, "destinationScene", destination);
            BuilderTools.SetText(doorway, "destinationDoorwayId", arrivalId);
            BuilderTools.SetReference(doorway, "arrivalPoint", arrival);
        }

        private static string[] Words(string name) =>
            name switch
            {
                "AirportCheckInCounter" => new[]
                {
                    "check_in_counter",
                    "check-in counter",
                    "탑승 수속을 하는 창구",
                    "Please go to the check-in counter.",
                    "탑승 수속 창구로 가 주세요.",
                },
                "AirportBaggageScanner" => new[]
                {
                    "baggage_scanner",
                    "baggage scanner",
                    "짐 안의 물건을 확인하는 검색 장비",
                    "Place your bag in the baggage scanner.",
                    "짐 검색 장비에 가방을 넣으세요.",
                },
                "AirportSecurityGate" => new[]
                {
                    "security_gate",
                    "security gate",
                    "몸에 위험한 물건이 있는지 검사하는 출입문",
                    "Walk through the security gate.",
                    "보안 검색문을 지나가세요.",
                },
                "AirportThreeSeatBench" => new[]
                {
                    "bench",
                    "bench",
                    "여러 사람이 함께 앉는 긴 의자",
                    "You can wait on this bench.",
                    "이 긴 의자에서 기다려도 돼요.",
                },
                "AircraftDoubleSeat" => new[]
                {
                    "aircraft_seat",
                    "aircraft seat",
                    "비행기 안에서 승객이 앉는 좌석",
                    "Please find your aircraft seat.",
                    "비행기 좌석을 찾아 주세요.",
                },
                "AirportLuggageCart" => new[]
                {
                    "luggage_cart",
                    "luggage cart",
                    "여행 가방을 옮길 때 쓰는 운반 수레",
                    "Use a luggage cart for your bags.",
                    "가방을 옮길 때 짐 운반 수레를 사용하세요.",
                },
                "AirportCheckInKiosk" => new[]
                {
                    "check_in_kiosk",
                    "check-in kiosk",
                    "화면을 조작해 직접 탑승 수속을 하는 기계",
                    "Print your boarding pass at the check-in kiosk.",
                    "셀프 수속 기계에서 탑승권을 인쇄하세요.",
                },
                "AirportGatePodium" => new[]
                {
                    "gate_counter",
                    "gate counter",
                    "탑승구에서 직원이 승객을 안내하는 창구",
                    "Ask the staff at the gate counter.",
                    "탑승구 안내 창구의 직원에게 물어보세요.",
                },
                "AirportBaggageTrailer" => new[]
                {
                    "baggage_trailer",
                    "baggage trailer",
                    "공항에서 위탁 수하물을 싣는 견인 수레",
                    "The bags are on the baggage trailer.",
                    "가방들이 수하물 운반 수레에 있어요.",
                },
                "AirportBaggageTug" => new[]
                {
                    "baggage_tug",
                    "baggage tug",
                    "공항에서 짐 수레를 끄는 견인 차량",
                    "The baggage tug pulls the trailers.",
                    "수하물 견인차가 수레들을 끌어요.",
                },
                "AircraftCockpitConsole" => new[]
                {
                    "cockpit_controls",
                    "cockpit controls",
                    "조종석에서 항공기를 조종하는 계기와 장치",
                    "Only pilots use the cockpit controls.",
                    "조종사만 조종석의 조종 장치를 사용해요.",
                },
                "AircraftServiceCart" => new[]
                {
                    "service_cart",
                    "service cart",
                    "기내에서 음료와 식사를 나르는 수레",
                    "The flight attendant is pushing a service cart.",
                    "승무원이 기내 서비스 수레를 밀고 있어요.",
                },
                "CarryOnSuitcase" => new[]
                {
                    "suitcase",
                    "suitcase",
                    "여행할 때 옷과 짐을 넣는 가방",
                    "Keep your suitcase with you.",
                    "여행 가방을 곁에 두세요.",
                },
                "RegionalJet" => new[]
                {
                    "airplane",
                    "airplane",
                    "날개와 엔진으로 하늘을 나는 항공기",
                    "Our airplane is waiting outside.",
                    "우리가 탈 비행기가 밖에서 기다리고 있어요.",
                },
                _ => null,
            };

        private static void Prop(
            string name,
            Transform parent,
            Vector3 position,
            float height,
            float yaw = 0
        )
        {
            var prefab = AssetDatabase.LoadAssetAtPath<GameObject>(Folder + "/" + name + ".prefab");
            var instance = BuilderTools.InstantiatePrefab(
                prefab,
                parent,
                position,
                Quaternion.Euler(0, yaw, 0)
            );
            instance.transform.localScale = Vector3.one * height;
        }

        private static void Block(
            string name,
            Transform parent,
            Vector3 position,
            Vector3 size,
            Color color
        )
        {
            var prefab = BuilderTools.CreatePrefabIfMissing(
                Folder + "/Modules/" + name + ".prefab",
                () =>
                {
                    GameObject unit = GameObject.CreatePrimitive(
                        name == "CabinWindow" ? PrimitiveType.Sphere : PrimitiveType.Cube
                    );
                    unit.name = name;
                    unit.GetComponent<Renderer>().sharedMaterial = Paint(name, color);
                    string word =
                        name == "Floor" ? "floor"
                        : name == "AirportSignBoard" ? "sign"
                        : name == "Ceiling" ? "ceiling"
                        : name == "Road" || name == "Apron" ? "road"
                        : name == "Glass" || name == "WindowFrame" || name == "CabinWindow"
                            ? "window"
                        : name == "OverheadBin" ? "cabinet"
                        : "wall";
                    ObjectWordDefinition definition =
                        name == "ConveyorBelt"
                            ? ObjectWordAuthoring.FindOrCreateWord(
                                "conveyor_belt",
                                "conveyor belt",
                                "물건을 자동으로 옮기는 회전식 운반 띠",
                                "Put your bag on the conveyor belt.",
                                "운반 벨트에 가방을 올려놓으세요."
                            )
                            : ObjectWordAuthoring.LoadWord(word);
                    BuilderTools.SetReference(
                        unit.AddComponent<HoverableObject>(),
                        "word",
                        definition
                    );
                    return unit;
                }
            );
            GameObject block = BuilderTools.InstantiatePrefab(
                prefab,
                parent,
                position,
                Quaternion.identity
            );
            block.transform.localScale = size;
        }

        private static Material Paint(string name, Color color)
        {
            string path = Art + "/" + name + ".mat";
            Material material = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (material != null)
                return material;
            material = new Material(Shader.Find("Universal Render Pipeline/Lit")) { color = color };
            material.SetFloat("_Smoothness", .15f);
            if (color.a < 1)
            {
                material.SetFloat("_Surface", 1);
                material.SetFloat("_SrcBlend", 5);
                material.SetFloat("_DstBlend", 10);
                material.SetFloat("_ZWrite", 0);
                material.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
                material.renderQueue = 3000;
            }
            AssetDatabase.CreateAsset(material, path);
            return material;
        }
    }
}
