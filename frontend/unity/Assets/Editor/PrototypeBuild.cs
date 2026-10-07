using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace LanguageTown.Editor
{
    public static class PrototypeBuild
    {
        [MenuItem("Language Town/Prepare scene")]
        public static void Prepare()
        {
            Directory.CreateDirectory("Assets/Scenes");
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            new GameObject("Prototype").AddComponent<PrototypeApp>();
            EditorSceneManager.SaveScene(scene, "Assets/Scenes/Town.unity");
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene("Assets/Scenes/Town.unity", true) };
            PlayerSettings.companyName = "SSAFY A305";
            PlayerSettings.productName = "Language Town";
            PlayerSettings.colorSpace = ColorSpace.Gamma;
            PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
            PlayerSettings.WebGL.template = "PROJECT:LanguageTown";
            PlayerSettings.defaultWebScreenWidth = 1280;
            PlayerSettings.defaultWebScreenHeight = 800;
            PlayerSettings.runInBackground = true;
            AssetDatabase.SaveAssets();
        }

        [MenuItem("Language Town/Build WebGL")]
        public static void WebGL()
        {
            Prepare();
            var result = BuildPipeline.BuildPlayer(new BuildPlayerOptions {
                scenes = new[] { "Assets/Scenes/Town.unity" },
                locationPathName = "Builds/WebGL", target = BuildTarget.WebGL,
                options = BuildOptions.None
            });
            if (result.summary.result != BuildResult.Succeeded)
                throw new Exception("WebGL build failed: " + result.summary.result);
            Debug.Log("PROTOTYPE_BUILD_OK bytes=" + result.summary.totalSize);
        }
    }
}
