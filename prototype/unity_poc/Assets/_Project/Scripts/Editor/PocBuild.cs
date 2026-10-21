using A305.Poc;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace A305.Editor
{
    /// <summary>
    /// PoC 씬을 코드로 만들고 WebGL로 빌드한다. 씬 파일을 손으로 고치지 않고 이 메서드로 다시 만든다.
    /// 배치 모드: Unity.exe -batchmode -quit -projectPath . -buildTarget WebGL -executeMethod A305.Editor.PocBuild.BuildWebGl
    /// </summary>
    public static class PocBuild
    {
        private const string ScenePath = "Assets/_Project/Scenes/WebGlPocScene.unity";
        private const string MatteMaterialPath = "Assets/_Project/Art/Materials/PlaceholderMatte.mat";
        private const string OutputPath = "Builds/WebGL";
        private const string WebGlTemplate = "PROJECT:A305Poc";

        [MenuItem("A305/PoC/Create Scene")]
        public static void CreateScene()
        {
            Material matte = LoadOrCreateMatteMaterial();
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            var runner = new GameObject("PocRunner").AddComponent<WebGlPocRunner>();

            // 씬이 재질을 참조해야 URP Lit 쉐이더가 WebGL 빌드에 들어간다.
            var serializedRunner = new SerializedObject(runner);
            serializedRunner.FindProperty("matteMaterial").objectReferenceValue = matte;
            serializedRunner.ApplyModifiedPropertiesWithoutUndo();

            EditorSceneManager.SaveScene(scene, ScenePath);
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

        [MenuItem("A305/PoC/Build WebGL")]
        public static void BuildWebGl()
        {
            CreateScene();
            PlayerSettings.WebGL.template = WebGlTemplate;

            var options = new BuildPlayerOptions
            {
                scenes = new[] { ScenePath },
                locationPathName = OutputPath,
                target = BuildTarget.WebGL,
                options = BuildOptions.None,
            };

            BuildReport report = BuildPipeline.BuildPlayer(options);
            BuildSummary summary = report.summary;
            Debug.Log(
                $"[PocBuild] {summary.result}, {summary.totalSize} bytes, {summary.totalTime.TotalSeconds:0}s, "
                    + $"errors {summary.totalErrors}"
            );

            if (Application.isBatchMode && summary.result != BuildResult.Succeeded)
            {
                EditorApplication.Exit(1);
            }
        }
    }
}
