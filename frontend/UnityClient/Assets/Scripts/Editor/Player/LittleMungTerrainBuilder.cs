using A305.EditorTools.Common;
using A305.Player;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace A305.EditorTools.Player
{
    public static class LittleMungTerrainBuilder
    {
        public const string PrefabPath =
            "Assets/Prefabs/Player/LittleMung/LittleMungTerrainPlayer.prefab";
        public const string ScenePath =
            "Assets/Scenes/Sandbox/LittleMungTerrainPlayerSandbox.unity";

        [MenuItem("Tools/A305/Player/Build Terrain Contact Sandbox")]
        public static void Build()
        {
            if (!BuilderTools.CanBuild())
                return;
            if (AssetDatabase.LoadAssetAtPath<GameObject>(PrefabPath) == null)
                AssetDatabase.CopyAsset(LittleMungPoseBuilder.PrefabPath, PrefabPath);
            var contents = PrefabUtility.LoadPrefabContents(PrefabPath);
            try
            {
                var model = contents.GetComponentInChildren<Animator>().gameObject;
                var oldContact = model.GetComponent<LittleMungGroundContact>();
                if (oldContact != null)
                    Object.DestroyImmediate(oldContact);
                if (model.GetComponent<LittleMungTerrainContact>() == null)
                    model.AddComponent<LittleMungTerrainContact>();
                var reference = Object.Instantiate(
                    AssetDatabase.LoadAssetAtPath<GameObject>(
                        LittleMungAdjustedRigBuilder.ModelPath
                    )
                );
                try
                {
                    var sourceAnimator = reference.GetComponent<Animator>();
                    var settings = new SerializedObject(
                        model.GetComponent<LittleMungTerrainContact>()
                    );
                    var up = settings.FindProperty("soleUp");
                    up.arraySize = 2;
                    up.GetArrayElementAtIndex(0).vector3Value = sourceAnimator
                        .GetBoneTransform(HumanBodyBones.LeftFoot)
                        .InverseTransformDirection(Vector3.up);
                    up.GetArrayElementAtIndex(1).vector3Value = sourceAnimator
                        .GetBoneTransform(HumanBodyBones.RightFoot)
                        .InverseTransformDirection(Vector3.up);
                    settings.ApplyModifiedPropertiesWithoutUndo();
                }
                finally
                {
                    Object.DestroyImmediate(reference);
                }
                PrefabUtility.SaveAsPrefabAsset(contents, PrefabPath);
            }
            finally
            {
                PrefabUtility.UnloadPrefabContents(contents);
            }
            if (AssetDatabase.LoadAssetAtPath<SceneAsset>(ScenePath) != null)
                return;
            AssetDatabase.CopyAsset(LittleMungPoseBuilder.ScenePath, ScenePath);
            var scene = EditorSceneManager.OpenScene(ScenePath, OpenSceneMode.Single);
            var old = Object.FindFirstObjectByType<PlayerMover>();
            var camera = Object.FindFirstObjectByType<PlayerCameraRig>();
            var player = BuilderTools.InstantiatePrefab(
                AssetDatabase.LoadAssetAtPath<GameObject>(PrefabPath),
                old.transform.parent,
                old.transform.position,
                old.transform.rotation
            );
            PlayerSandboxBuilder.ConnectPlayerAndCamera(player, camera.gameObject);
            Object.DestroyImmediate(old.gameObject);
            EditorSceneManager.SaveScene(scene);
            AssetDatabase.SaveAssets();
        }
    }
}
