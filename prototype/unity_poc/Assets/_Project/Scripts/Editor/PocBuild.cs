using A305.Game;
using A305.Poc;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace A305.Editor
{
    /// <summary>
    /// 장면을 코드로 만들고 WebGL로 빌드한다. 씬 파일을 손으로 고치지 않고 이 메서드로 다시 만든다.
    /// PoC: -executeMethod A305.Editor.PocBuild.BuildWebGl (Builds/WebGL)
    /// 거리·카페: -executeMethod A305.Editor.PocBuild.BuildGame (Builds/Game)
    /// 배치 모드: Unity.exe -batchmode -quit -projectPath . -buildTarget WebGL -executeMethod ...
    /// </summary>
    public static class PocBuild
    {
        private const string PocScenePath = "Assets/_Project/Scenes/WebGlPocScene.unity";
        private const string GameScenePath = "Assets/_Project/Scenes/StreetCafeScene.unity";
        private const string MatteMaterialPath = "Assets/_Project/Art/Materials/PlaceholderMatte.mat";

        [MenuItem("A305/PoC/Create Scene")]
        public static void CreateScene()
        {
            CreateSceneWith<WebGlPocRunner>(PocScenePath, "PocRunner");
        }

        [MenuItem("A305/Game/Create Scene")]
        public static void CreateGameScene()
        {
            CreateSceneWith<StreetCafeBootstrap>(GameScenePath, "Bootstrap");
        }

        [MenuItem("A305/PoC/Build WebGL")]
        public static void BuildWebGl()
        {
            CreateScene();
            Build(PocScenePath, "Builds/WebGL", "PROJECT:A305Poc");
        }

        [MenuItem("A305/Game/Build WebGL")]
        public static void BuildGame()
        {
            CreateGameScene();
            Build(GameScenePath, "Builds/Game", "PROJECT:A305Game");
        }

        // 씬이 무광 재질을 참조해야 URP Lit 쉐이더가 WebGL 빌드에 들어간다 (빠지면 분홍색).
        private static void CreateSceneWith<T>(string scenePath, string objectName)
            where T : MonoBehaviour
        {
            Material matte = LoadOrCreateMatteMaterial();
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            var component = new GameObject(objectName).AddComponent<T>();

            var serialized = new SerializedObject(component);
            serialized.FindProperty("matteMaterial").objectReferenceValue = matte;
            serialized.ApplyModifiedPropertiesWithoutUndo();

            EditorSceneManager.SaveScene(scene, scenePath);
        }

        private static void Build(string scenePath, string outputPath, string webGlTemplate)
        {
            PlayerSettings.WebGL.template = webGlTemplate;

            var options = new BuildPlayerOptions
            {
                scenes = new[] { scenePath },
                locationPathName = outputPath,
                target = BuildTarget.WebGL,
                options = BuildOptions.None,
            };

            BuildReport report = BuildPipeline.BuildPlayer(options);
            BuildSummary summary = report.summary;
            Debug.Log(
                $"[PocBuild] {outputPath}: {summary.result}, {summary.totalSize} bytes, {summary.totalTime.TotalSeconds:0}s, "
                    + $"errors {summary.totalErrors}"
            );

            if (Application.isBatchMode && summary.result != BuildResult.Succeeded)
            {
                EditorApplication.Exit(1);
            }
        }

        private static Material LoadOrCreateMatteMaterial()
        {
            var material = AssetDatabase.LoadAssetAtPath<Material>(MatteMaterialPath);
            if (material != null)
            {
                return material;
            }

            material = new Material(Shader.Find("Universal Render Pipeline/Lit"));
            material.SetFloat("_Smoothness", 0f);
            material.SetFloat("_Metallic", 0f);
            System.IO.Directory.CreateDirectory(System.IO.Path.GetDirectoryName(MatteMaterialPath));
            AssetDatabase.CreateAsset(material, MatteMaterialPath);
            AssetDatabase.SaveAssets();
            return material;
        }
    }
}
