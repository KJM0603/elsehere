using System;
using System.IO;
using System.Linq;
using A305.World;
using UnityEditor;
using UnityEngine;

namespace A305.EditorTools.World
{
    [InitializeOnLoad]
    internal static class TownStreamingPlayModeSetup
    {
        static TownStreamingPlayModeSetup()
        {
            EditorApplication.playModeStateChanged += Prepare;
        }

        private static void Prepare(PlayModeStateChange change)
        {
            if (change != PlayModeStateChange.ExitingEditMode)
                return;
            var settings = AssetDatabase.LoadAssetAtPath<TownStreamingSettings>(
                TownStreamingBuilder.SettingsPath
            );
            if (settings == null)
                return;
            string folder = Path.Combine(
                "Library/TownStreaming/StandaloneWindows64",
                settings.Revision
            );
            string[] chunks = Directory.GetFiles(
                "Assets/Art/World/TownStreaming/Chunks",
                "*.asset"
            );
            if (
                chunks.All(path =>
                    File.Exists(Path.Combine(folder, Path.GetFileNameWithoutExtension(path)))
                ) && (!settings.SharedBundle || File.Exists(Path.Combine(folder, "town_shared")))
            )
                return;
            try
            {
                TownStreamingBuilder.BuildBundles(BuildTarget.StandaloneWindows64);
            }
            catch (Exception error)
            {
                EditorApplication.isPlaying = false;
                Debug.LogException(error);
            }
        }
    }
}
