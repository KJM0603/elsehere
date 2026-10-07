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
            // Serialized assets keep native renderer/collider types, shaders and fonts in WebGL.
            Directory.CreateDirectory("Assets/Resources/Primitives");
            foreach (var type in new[] { PrimitiveType.Cube, PrimitiveType.Sphere, PrimitiveType.Capsule, PrimitiveType.Cylinder })
            {
                var primitive = GameObject.CreatePrimitive(type);
                PrefabUtility.SaveAsPrefabAsset(primitive, "Assets/Resources/Primitives/" + type + ".prefab");
                UnityEngine.Object.DestroyImmediate(primitive);
            }
            var label = new GameObject("Label").AddComponent<TextMesh>();
            label.font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            var fontMaterial = AssetDatabase.LoadAssetAtPath<Material>("Assets/Resources/Primitives/WorldLabel.mat");
            if (fontMaterial == null)
            {
                fontMaterial = new Material(Shader.Find("LanguageTown/WorldLabel"));
                AssetDatabase.CreateAsset(fontMaterial, "Assets/Resources/Primitives/WorldLabel.mat");
            }
            fontMaterial.mainTexture = label.font.material.mainTexture;
            label.GetComponent<MeshRenderer>().sharedMaterial = fontMaterial;
            PrefabUtility.SaveAsPrefabAsset(label.gameObject, "Assets/Resources/Primitives/Label.prefab");
            UnityEngine.Object.DestroyImmediate(label.gameObject);
            Directory.CreateDirectory("Assets/Scenes");
            var scene = File.Exists("Assets/Scenes/Town.unity")
                ? EditorSceneManager.OpenScene("Assets/Scenes/Town.unity", OpenSceneMode.Single)
                : EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            if (UnityEngine.Object.FindFirstObjectByType<PrototypeApp>() == null)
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
