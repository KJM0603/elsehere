using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using A305.EditorTools.Common;
using A305.Npc;
using A305.Player;
using A305.World;
using TMPro;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;
using Object = UnityEngine.Object;

namespace A305.EditorTools.World
{
    /// <summary>디자인 원본을 보존하고 배포 씬의 상세 메시·재질을 스트리밍 데이터로 분리한다.</summary>
    public sealed class TownStreamingBuilder : BuildPlayerProcessor, IPostprocessBuildWithReport
    {
        public const string AuthoringScene =
            "Assets/Scenes/Sandbox/TownStreaming/TownAuthoring.unity";
        public const string ProductionScene = "Assets/Scenes/Production/TownScene.unity";
        public const string SettingsPath = "Assets/Data/World/TownStreamingSettings.asset";
        private const string ChunkFolder = "Assets/Art/World/TownStreaming/Chunks";
        private const string EnvironmentPath =
            "Assets/Prefabs/World/TownStreaming/Environment.prefab";
        public override int callbackOrder => 100;

        [InitializeOnLoadMethod]
        private static void RegisterPlayerBuild()
        {
            BuildPlayerWindow.RegisterBuildPlayerHandler(options =>
            {
                PrepareBundles(options.target);
                BuildPlayerWindow.DefaultBuildMethods.BuildPlayer(options);
            });
        }

        public static void PrepareBundles(BuildTarget target)
        {
            if (File.Exists(SettingsPath))
                BuildBundles(target);
        }

        public static Mesh CreateCollisionCopy(Mesh mesh)
        {
            Mesh readable = Object.Instantiate(mesh);
            try
            {
                var serialized = new SerializedObject(readable);
                serialized.FindProperty("m_IsReadable").boolValue = true;
                serialized.ApplyModifiedPropertiesWithoutUndo();
                return new Mesh
                {
                    name = mesh.name + "_Collision",
                    indexFormat = mesh.indexFormat,
                    vertices = readable.vertices,
                    triangles = readable.triangles,
                    bounds = mesh.bounds,
                };
            }
            finally
            {
                Object.DestroyImmediate(readable);
            }
        }

        private sealed class Group
        {
            public string Name;
            public Bounds Bounds;
            public readonly List<MeshFilter> Filters = new List<MeshFilter>();
            public readonly List<MeshRenderer> Renderers = new List<MeshRenderer>();
            public readonly List<MeshCollider> Colliders = new List<MeshCollider>();
        }

        [MenuItem("Tools/A305/World/Build Town Streaming")]
        public static void Build()
        {
            if (!BuilderTools.CanBuild())
                return;
            EnsureFolder(Path.GetDirectoryName(AuthoringScene));
            if (
                !File.Exists(AuthoringScene)
                && !AssetDatabase.CopyAsset(ProductionScene, AuthoringScene)
            )
                throw new IOException("Town 디자인 원본을 보존하지 못했습니다.");
            Scene scene = EditorSceneManager.OpenScene(ProductionScene);
            Transform original = scene
                .GetRootGameObjects()
                .Single(root => root.name == "Environment")
                .transform;
            Scene authoring = EditorSceneManager.OpenScene(AuthoringScene, OpenSceneMode.Additive);
            Transform design = authoring
                .GetRootGameObjects()
                .Single(root => root.name == "Environment")
                .transform;
            SceneManager.SetActiveScene(scene);
            var replacements = new Dictionary<Object, Object>();
            Transform environment = CloneHierarchy(design, null, replacements);
            CopyComponents(design, replacements);
            MapHierarchy(original, environment, replacements);
            foreach (
                GameObject root in authoring
                    .GetRootGameObjects()
                    .Where(root => root.name != "Environment")
            )
            {
                GameObject current = scene
                    .GetRootGameObjects()
                    .FirstOrDefault(item => item.name == root.name);
                if (current != null)
                    MapHierarchy(root.transform, current.transform, replacements);
            }
            foreach (GameObject root in scene.GetRootGameObjects())
            {
                if (root == original.gameObject)
                    continue;
                foreach (Component component in root.GetComponentsInChildren<Component>(true))
                    Remap(component, replacements);
            }
            Object.DestroyImmediate(original.gameObject);
            EditorSceneManager.CloseScene(authoring, true);

            EnsureFolder(Path.GetDirectoryName(SettingsPath));
            var settings = AssetDatabase.LoadAssetAtPath<TownStreamingSettings>(SettingsPath);
            if (settings == null)
            {
                settings = ScriptableObject.CreateInstance<TownStreamingSettings>();
                AssetDatabase.CreateAsset(settings, SettingsPath);
            }
            Dictionary<string, Group> groups = Collect(environment, settings.CellSizeMeters);
            EnsureFolder(ChunkFolder);
            const string collisionFolder = "Assets/Art/World/TownStreaming/Collision";
            EnsureFolder(collisionFolder);
            var collisionCopies = new Dictionary<Mesh, Mesh>();
            Mesh CollisionOf(Mesh source)
            {
                if (source.isReadable)
                    return source;
                if (collisionCopies.TryGetValue(source, out Mesh prepared))
                    return prepared;
                AssetDatabase.TryGetGUIDAndLocalFileIdentifier(
                    source,
                    out string guid,
                    out long localId
                );
                string path = collisionFolder + "/" + guid + "_" + localId + ".asset";
                Mesh copy = CreateCollisionCopy(source);
                prepared = AssetDatabase.LoadAssetAtPath<Mesh>(path);
                if (prepared == null)
                {
                    AssetDatabase.CreateAsset(copy, path);
                    prepared = copy;
                }
                else
                {
                    EditorUtility.CopySerialized(copy, prepared);
                    Object.DestroyImmediate(copy);
                    EditorUtility.SetDirty(prepared);
                }
                collisionCopies.Add(source, prepared);
                return prepared;
            }
            var bindings = new List<TownChunkBinding>();
            foreach (Group group in groups.Values.OrderBy(item => item.Name))
            {
                var root = new GameObject(group.Name);
                root.transform.SetParent(environment, false);
                var proxy = new GameObject("DistantShapes");
                proxy.transform.SetParent(root.transform, false);
                AddBuildingShapes(environment, group, proxy.transform, settings.CellSizeMeters);
                var data = ScriptableObject.CreateInstance<TownChunkData>();
                data.Configure(
                    group
                        .Filters.Select(
                            (filter, index) =>
                                new TownChunkData.Surface
                                {
                                    mesh = filter.sharedMesh,
                                    materials = group.Renderers[index].sharedMaterials,
                                }
                        )
                        .ToArray(),
                    group.Colliders.Select(collider => CollisionOf(collider.sharedMesh)).ToArray()
                );
                string dataPath = ChunkFolder + "/" + group.Name + ".asset";
                TownChunkData existing = AssetDatabase.LoadAssetAtPath<TownChunkData>(dataPath);
                if (existing == null)
                    AssetDatabase.CreateAsset(data, dataPath);
                else
                {
                    EditorUtility.CopySerialized(data, existing);
                    Object.DestroyImmediate(data);
                    EditorUtility.SetDirty(existing);
                }
                var binding = root.AddComponent<TownChunkBinding>();
                binding.Configure(
                    group.Name,
                    group.Bounds,
                    group.Filters.ToArray(),
                    group.Renderers.ToArray(),
                    group.Colliders.ToArray(),
                    proxy
                );
                binding.Release();
                bindings.Add(binding);
            }
            foreach (
                string stale in Directory
                    .GetFiles(ChunkFolder, "*.asset")
                    .Where(path => !groups.ContainsKey(Path.GetFileNameWithoutExtension(path)))
            )
                AssetDatabase.DeleteAsset(stale.Replace('\\', '/'));
            AssetDatabase.SaveAssets();
            string revision = Hash128
                .Compute(
                    Application.unityVersion
                        + "|"
                        + string.Join(
                            "|",
                            Directory
                                .GetFiles(ChunkFolder, "*.asset")
                                .OrderBy(path => path, StringComparer.Ordinal)
                                .Select(path =>
                                    AssetDatabase
                                        .GetAssetDependencyHash(path.Replace('\\', '/'))
                                        .ToString()
                                )
                        )
                )
                .ToString();
            string[] dependencies = SharedDependencies();
            settings.ConfigureBuild(revision, dependencies.Length > 0);
            EditorUtility.SetDirty(settings);
            PlayerMover player = scene
                .GetRootGameObjects()
                .SelectMany(root => root.GetComponentsInChildren<PlayerMover>(true))
                .Single();
            var streaming = environment.gameObject.AddComponent<TownStreaming>();
            streaming.Configure(settings, player.transform, bindings.ToArray());
            // 플레이어는 프리팹 밖 참조다. 저장 후 씬 인스턴스에서 연결한다.
            streaming.Configure(settings, null, bindings.ToArray());
            EnsureFolder(Path.GetDirectoryName(EnvironmentPath));
            PrefabUtility.SaveAsPrefabAssetAndConnect(
                environment.gameObject,
                EnvironmentPath,
                InteractionMode.AutomatedAction
            );
            streaming.Configure(settings, player.transform, bindings.ToArray());
            PrefabUtility.RecordPrefabInstancePropertyModifications(streaming);
            EditorSceneManager.MarkSceneDirty(scene);
            AssetDatabase.SaveAssets();
            EditorSceneManager.SaveScene(scene, ProductionScene);
            BuildBundles(BuildTarget.StandaloneWindows64);
            string report = Path.GetFullPath(
                Path.Combine(Application.dataPath, "../../../artifacts/town-streaming/bake.txt")
            );
            Directory.CreateDirectory(Path.GetDirectoryName(report));
            File.WriteAllLines(
                report,
                groups.Values.Select(group =>
                    $"{group.Name}: {group.Filters.Count} surfaces, {group.Colliders.Count} mesh colliders, {group.Bounds}"
                )
            );
            Debug.Log($"Town 스트리밍 {bindings.Count}구역 구성 완료. 원본: {AuthoringScene}");
        }

        private static bool Eligible(Transform item, Transform environment)
        {
            string path = AnimationUtility.CalculateTransformPath(item, environment);
            string[] resident =
            {
                "SummerClouds",
                "OvercastClouds",
                "FutureDistrictClouds",
                "TownHorizonBoundaries",
                "TownMainstreet/StreetBase",
                "TownMainstreet/StreetLife/Taxi",
                "TownMainstreet/StreetLife/Sedan",
                "TownMainstreet/PoliceParking",
                // 긴 직선 도로 끝에서 계속 보이므로 상자 대체 형상 없이 상주시킨다.
                "TownAirportTerminalBuilding",
            };
            return item.name != "ResidencePaving"
                && !resident.Any(prefix =>
                    path == prefix || path.StartsWith(prefix + "/", StringComparison.Ordinal)
                )
                && item.GetComponent<TMP_Text>() == null;
        }

        private static Dictionary<string, Group> Collect(Transform environment, float cellSize)
        {
            var groups = new Dictionary<string, Group>();
            Group For(Transform item, Bounds bounds)
            {
                Transform building = BuildingRoot(item, environment);
                string key = CellName(
                    building != null ? building.position : bounds.center,
                    cellSize
                );
                if (!groups.TryGetValue(key, out Group group))
                    groups.Add(key, group = new Group { Name = key, Bounds = bounds });
                else
                    group.Bounds.Encapsulate(bounds);
                return group;
            }
            foreach (
                MeshRenderer renderer in environment.GetComponentsInChildren<MeshRenderer>(true)
            )
            {
                MeshFilter filter = renderer.GetComponent<MeshFilter>();
                if (
                    filter == null
                    || filter.sharedMesh == null
                    || !Eligible(renderer.transform, environment)
                    || renderer.bounds.size.x > 64
                    || renderer.bounds.size.z > 64
                )
                    continue;
                Group group = For(renderer.transform, renderer.bounds);
                group.Filters.Add(filter);
                group.Renderers.Add(renderer);
            }
            foreach (
                MeshCollider collider in environment.GetComponentsInChildren<MeshCollider>(true)
            )
            {
                if (collider.sharedMesh == null || !Eligible(collider.transform, environment))
                    continue;
                Bounds bounds = collider.bounds;
                if (bounds.size == Vector3.zero)
                    bounds = new Bounds(collider.transform.position, Vector3.one);
                For(collider.transform, bounds).Colliders.Add(collider);
            }
            return groups;
        }

        private static Transform BuildingRoot(Transform item, Transform environment)
        {
            Transform current = item;
            while (current != null && current != environment)
            {
                if (
                    (
                        current.parent == environment
                        && current.name.EndsWith("Building", StringComparison.Ordinal)
                    )
                    || current.name == "DrugstoreFront"
                    || current.parent.name == "BackgroundBuildings"
                )
                    return current;
                current = current.parent;
            }
            return null;
        }

        private static string CellName(Vector3 position, float cellSize) =>
            $"town_{Mathf.FloorToInt(position.x / cellSize)}_{Mathf.FloorToInt(position.z / cellSize)}".Replace(
                "-",
                "m"
            );

        private static void AddBuildingShapes(
            Transform environment,
            Group group,
            Transform parent,
            float cellSize
        )
        {
            foreach (
                Transform building in group
                    .Renderers.Select(renderer => BuildingRoot(renderer.transform, environment))
                    .Where(item => item != null)
                    .Distinct()
            )
            {
                if (CellName(building.position, cellSize) != group.Name)
                    continue;
                Renderer[] surfaces = building.GetComponentsInChildren<MeshRenderer>(true);
                if (surfaces.Length == 0)
                    continue;
                Bounds bounds = surfaces[0].bounds;
                foreach (Renderer surface in surfaces)
                    bounds.Encapsulate(surface.bounds);
                GameObject shape = GameObject.CreatePrimitive(PrimitiveType.Cube);
                shape.name = "Distant_" + building.name;
                shape.layer = 2;
                shape.transform.SetParent(parent, false);
                shape.transform.position = bounds.center;
                shape.transform.localScale = bounds.size;
                Object.DestroyImmediate(shape.GetComponent<Collider>());
                shape.GetComponent<Renderer>().sharedMaterial = ProxyMaterial();
            }
        }

        private static Material ProxyMaterial()
        {
            string path = "Assets/Art/World/TownStreaming/DistantBuilding.mat";
            Material material = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (material != null)
                return material;
            EnsureFolder(Path.GetDirectoryName(path));
            material = new Material(Shader.Find("Universal Render Pipeline/Lit"))
            {
                color = new Color(.66f, .47f, .32f),
            };
            AssetDatabase.CreateAsset(material, path);
            return material;
        }

        private static Transform CloneHierarchy(
            Transform source,
            Transform parent,
            Dictionary<Object, Object> replacements
        )
        {
            if (
                source.GetComponentInParent<NpcIdentity>() != null
                && PrefabUtility.IsAnyPrefabInstanceRoot(source.gameObject)
            )
            {
                string prefabPath = PrefabUtility.GetPrefabAssetPathOfNearestInstanceRoot(
                    source.gameObject
                );
                GameObject prefab = AssetDatabase.LoadAssetAtPath<GameObject>(prefabPath);
                var instance = (GameObject)
                    PrefabUtility.InstantiatePrefab(prefab, source.gameObject.scene);
                SceneManager.MoveGameObjectToScene(instance, SceneManager.GetActiveScene());
                instance.name = source.name;
                instance.transform.SetParent(parent, false);
                PrefabUtility.SetPropertyModifications(
                    instance,
                    PrefabUtility.GetPropertyModifications(source.gameObject)
                );
                MapHierarchy(source, instance.transform, replacements, true);
                return instance.transform;
            }
            var target =
                source is RectTransform
                    ? new GameObject(source.name, typeof(RectTransform))
                    : new GameObject(source.name);
            target.transform.SetParent(parent, false);
            target.transform.localPosition = source.localPosition;
            target.transform.localRotation = source.localRotation;
            target.transform.localScale = source.localScale;
            if (source is RectTransform rectangle)
            {
                var copy = (RectTransform)target.transform;
                copy.anchorMin = rectangle.anchorMin;
                copy.anchorMax = rectangle.anchorMax;
                copy.pivot = rectangle.pivot;
                copy.sizeDelta = rectangle.sizeDelta;
                copy.anchoredPosition3D = rectangle.anchoredPosition3D;
            }
            target.layer = source.gameObject.layer;
            target.tag = source.tag;
            target.SetActive(source.gameObject.activeSelf);
            GameObjectUtility.SetStaticEditorFlags(
                target,
                GameObjectUtility.GetStaticEditorFlags(source.gameObject)
                    & ~StaticEditorFlags.BatchingStatic
            );
            replacements[source.gameObject] = target;
            replacements[source] = target.transform;
            foreach (Transform child in source)
                CloneHierarchy(child, target.transform, replacements);
            return target.transform;
        }

        private static void CopyComponents(
            Transform source,
            Dictionary<Object, Object> replacements
        )
        {
            foreach (Transform item in source.GetComponentsInChildren<Transform>(true))
            {
                GameObject target = (GameObject)replacements[item.gameObject];
                var copiedCounts = new Dictionary<Type, int>();
                foreach (Component component in item.GetComponents<Component>())
                {
                    if (component == null || component is Transform)
                        continue;
                    Type type = component.GetType();
                    int ordinal = copiedCounts.TryGetValue(type, out int count) ? count : 0;
                    copiedCounts[type] = ordinal + 1;
                    Component copy = target.GetComponents(type).ElementAtOrDefault(ordinal);
                    if (copy == null)
                        copy = target.AddComponent(component.GetType());
                    EditorUtility.CopySerialized(component, copy);
                    replacements[component] = copy;
                }
                // NPC 인스턴스에서 제거한 플레이어 전용 보정 컴포넌트도 유지한다.
                foreach (Component copy in target.GetComponents<Component>().Reverse())
                {
                    if (copy == null || copy is Transform)
                        continue;
                    Type type = copy.GetType();
                    int retained = copiedCounts.TryGetValue(type, out int count) ? count : 0;
                    if (Array.IndexOf(target.GetComponents(type), copy) >= retained)
                        Object.DestroyImmediate(copy);
                }
            }
        }

        private static void MapHierarchy(
            Transform source,
            Transform target,
            Dictionary<Object, Object> replacements,
            bool preserveAppearance = false
        )
        {
            replacements[source] = target;
            replacements[source.gameObject] = target.gameObject;
            if (preserveAppearance)
            {
                target.localPosition = source.localPosition;
                target.localRotation = source.localRotation;
                target.localScale = source.localScale;
                target.gameObject.SetActive(source.gameObject.activeSelf);
                PrefabUtility.RecordPrefabInstancePropertyModifications(target);
            }
            var ordinals = new Dictionary<Type, int>();
            foreach (Component component in source.GetComponents<Component>())
            {
                if (component == null || component is Transform)
                    continue;
                Type type = component.GetType();
                int ordinal = ordinals.TryGetValue(type, out int value) ? value : 0;
                ordinals[type] = ordinal + 1;
                Component match = target.GetComponents(type).ElementAtOrDefault(ordinal);
                if (match != null)
                    replacements[component] = match;
            }
            var childOrdinals = new Dictionary<string, int>();
            foreach (Transform child in source)
            {
                int ordinal = childOrdinals.TryGetValue(child.name, out int value) ? value : 0;
                childOrdinals[child.name] = ordinal + 1;
                Transform match = target
                    .Cast<Transform>()
                    .Where(item => item.name == child.name)
                    .ElementAtOrDefault(ordinal);
                if (match != null)
                    MapHierarchy(child, match, replacements, preserveAppearance);
                else if (preserveAppearance)
                    CloneHierarchy(child, target, replacements);
            }
            if (preserveAppearance)
                foreach (Transform child in target.Cast<Transform>().ToArray())
                    if (!replacements.ContainsValue(child))
                        Object.DestroyImmediate(child.gameObject);
        }

        private static void Remap(Component component, Dictionary<Object, Object> replacements)
        {
            if (component == null)
                return;
            var serialized = new SerializedObject(component);
            SerializedProperty property = serialized.GetIterator();
            while (property.Next(true))
                if (
                    property.propertyType == SerializedPropertyType.ObjectReference
                    && property.propertyPath != "m_GameObject"
                    && property.propertyPath != "m_CorrespondingSourceObject"
                    && property.propertyPath != "m_PrefabInstance"
                    && property.propertyPath != "m_PrefabAsset"
                    && property.objectReferenceValue != null
                    && replacements.TryGetValue(
                        property.objectReferenceValue,
                        out Object replacement
                    )
                )
                    property.objectReferenceValue = replacement;
            serialized.ApplyModifiedPropertiesWithoutUndo();
            if (PrefabUtility.IsPartOfPrefabInstance(component))
                PrefabUtility.RecordPrefabInstancePropertyModifications(component);
        }

        private static void EnsureFolder(string path)
        {
            Directory.CreateDirectory(path);
            AssetDatabase.Refresh();
        }

        private static string[] SharedDependencies()
        {
            string[] chunks = Directory
                .GetFiles(ChunkFolder, "*.asset")
                .Select(path => path.Replace('\\', '/'))
                .ToArray();
            var usage = new Dictionary<string, int>();
            foreach (string chunk in chunks)
            foreach (
                string dependency in AssetDatabase
                    .GetDependencies(chunk)
                    .Where(path =>
                        path.StartsWith("Assets/", StringComparison.Ordinal)
                        && !chunks.Contains(path)
                        && !path.EndsWith(".cs", StringComparison.Ordinal)
                    )
            )
                usage[dependency] = usage.TryGetValue(dependency, out int count) ? count + 1 : 1;
            return usage.Where(entry => entry.Value > 1).Select(entry => entry.Key).ToArray();
        }

        public static string PlatformFolder(BuildTarget target) =>
            target == BuildTarget.WebGL
                ? "WebGL_" + EditorUserBuildSettings.webGLBuildSubtarget
                : target.ToString();

        public static string BuildBundles(BuildTarget target)
        {
            var settings = AssetDatabase.LoadAssetAtPath<TownStreamingSettings>(SettingsPath);
            string folder = Path.GetFullPath(
                "Library/TownStreaming/" + PlatformFolder(target) + "/" + settings.Revision
            );
            Directory.CreateDirectory(folder);
            var builds = Directory
                .GetFiles(ChunkFolder, "*.asset")
                .Select(path => new AssetBundleBuild
                {
                    assetBundleName = Path.GetFileNameWithoutExtension(path),
                    assetNames = new[] { path.Replace('\\', '/') },
                })
                .ToList();
            string[] shared = SharedDependencies();
            if (shared.Length > 0)
                builds.Add(
                    new AssetBundleBuild { assetBundleName = "town_shared", assetNames = shared }
                );
            if (
                BuildPipeline.BuildAssetBundles(
                    folder,
                    builds.ToArray(),
                    BuildAssetBundleOptions.ChunkBasedCompression
                        | BuildAssetBundleOptions.StrictMode,
                    target
                ) == null
            )
                throw new BuildFailedException("Town 상세 청크 AssetBundle 생성 실패");
            return folder;
        }

        public override void PrepareForBuild(BuildPlayerContext context)
        {
            if (!File.Exists(SettingsPath))
                return;
            BuildTarget target = context.BuildPlayerOptions.target;
            var settings = AssetDatabase.LoadAssetAtPath<TownStreamingSettings>(SettingsPath);
            string folder = Path.GetFullPath(
                "Library/TownStreaming/" + PlatformFolder(target) + "/" + settings.Revision
            );
            // 이 버전의 Editor에서는 중첩 번들 빌드가 BuildReport를 손상시킨다.
            // 플레이어 빌드 진입 전에 생성하고, 여기서는 파일 등록만 한다.
            if (
                !Directory.Exists(folder)
                || !Directory
                    .GetFiles(ChunkFolder, "*.asset")
                    .All(path =>
                        File.Exists(Path.Combine(folder, Path.GetFileNameWithoutExtension(path)))
                    )
                || (settings.SharedBundle && !File.Exists(Path.Combine(folder, "town_shared")))
            )
                throw new BuildFailedException(
                    "플레이어 빌드 전에 Town 상세 번들을 준비해야 합니다."
                );
            context.AddAdditionalPathToStreamingAssets(
                folder,
                "TownStreaming/" + PlatformFolder(target) + "/" + settings.Revision
            );
        }

        public void OnPostprocessBuild(BuildReport report)
        {
            var settings = AssetDatabase.LoadAssetAtPath<TownStreamingSettings>(SettingsPath);
            if (settings == null)
                return;
            string platform = PlatformFolder(report.summary.platform);
            string root =
                report.summary.platform == BuildTarget.WebGL
                    ? report.summary.outputPath
                    : Path.Combine(
                        Path.GetDirectoryName(report.summary.outputPath),
                        Path.GetFileNameWithoutExtension(report.summary.outputPath) + "_Data"
                    );
            string[] platforms =
                report.summary.platform == BuildTarget.WebGL
                    ? new[] { "WebGL_Generic", "WebGL_ASTC" }
                    : new[] { platform };
            foreach (string variant in platforms)
            {
                string source = Path.GetFullPath(
                    "Library/TownStreaming/" + variant + "/" + settings.Revision
                );
                if (!Directory.Exists(source))
                    continue;
                string destination = Path.Combine(
                    root,
                    "StreamingAssets/TownStreaming",
                    variant,
                    settings.Revision
                );
                Directory.CreateDirectory(destination);
                foreach (
                    string file in Directory
                        .GetFiles(source)
                        .Where(file => !file.EndsWith(".manifest", StringComparison.Ordinal))
                )
                    File.Copy(file, Path.Combine(destination, Path.GetFileName(file)), true);
            }
        }
    }
}
