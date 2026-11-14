using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using A305.Npc;
using A305.Player;
using A305.Tutorial;
using A305.Weather;
using A305.World;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Profiling;
using UnityEngine.SceneManagement;
using Object = UnityEngine.Object;

namespace A305.EditorTools.World
{
    [InitializeOnLoad]
    public static class TownStreamingVerification
    {
        private const string Key = "A305.TownStreamingVerification";
        private static int stage;
        private static Task pending;
        private static double started;
        private static double next;
        private static Pose origin;
        private static readonly List<string> records = new List<string>();
        private static readonly List<string> errors = new List<string>();
        private static string Output =>
            Path.GetFullPath(
                Path.Combine(Application.dataPath, "../../../artifacts/town-streaming/play")
            );

        static TownStreamingVerification()
        {
            Application.logMessageReceived += (message, stack, type) =>
            {
                if (
                    SessionState.GetInt(Key, 0) == 1
                    && (
                        type == LogType.Error || type == LogType.Exception || type == LogType.Assert
                    )
                    // 로컬 검수에서는 서버를 띄우지 않는다. 연결 실패 외의 실행 오류는 모두 실패다.
                    && !message.StartsWith("Curl error 7:", StringComparison.Ordinal)
                )
                {
                    // Editor 검색 인덱스 초기화 오류는 게임 실행 오류와 구분해 원문을 기록한다.
                    if (stack.Contains("UnityEditor.Search.SearchInit.IndexationOnStartup"))
                        records.Add("EDITOR_SEARCH_INDEX " + message + "\n" + stack);
                    else
                        errors.Add("FAIL " + message + "\n" + stack);
                }
            };
            EditorApplication.update += Update;
            EditorApplication.playModeStateChanged += change =>
            {
                if (SessionState.GetInt(Key, 0) == 0)
                    return;
                if (change == PlayModeStateChange.EnteredPlayMode)
                {
                    stage = 0;
                    started = EditorApplication.timeSinceStartup;
                    next = started + 2;
                    records.Clear();
                    errors.Clear();
                    pending = null;
                    TutorialState.MarkFinishedOnServer();
                }
                if (change == PlayModeStateChange.EnteredEditMode)
                {
                    int outcome = SessionState.GetInt(Key, 0);
                    SessionState.EraseInt(Key);
                    if (Application.isBatchMode)
                        EditorApplication.Exit(outcome == 2 ? 0 : 1);
                }
            };
        }

        [MenuItem("Tools/A305/World/Verify Town Streaming")]
        public static void Run()
        {
            EditorSceneManager.OpenScene(TownStreamingBuilder.ProductionScene);
            SessionState.SetInt(Key, 1);
            EditorApplication.EnterPlaymode();
        }

        private static void Update()
        {
            if (
                SessionState.GetInt(Key, 0) != 1
                || !EditorApplication.isPlaying
                || EditorApplication.timeSinceStartup < next
            )
                return;
            try
            {
                if (EditorApplication.timeSinceStartup - started > 240)
                    throw new TimeoutException("Town streaming verification timeout");
                if (pending != null && !pending.IsCompleted)
                    return;
                pending?.GetAwaiter().GetResult();
                pending = null;
                if (SpaceTravel.IsTraveling || SpaceTravelCurtain.IsCoveringScreen)
                    return;
                var streaming = Object.FindFirstObjectByType<TownStreaming>();
                if (
                    SceneManager.GetActiveScene().name == "TownScene"
                    && (streaming == null || !streaming.IsReady)
                )
                    return;
                if (streaming != null && streaming.LastError != null)
                    throw new Exception(streaming.LastError);
                PlayerMover player = Object.FindFirstObjectByType<PlayerMover>();
                PlayerCameraRig camera = Object.FindFirstObjectByType<PlayerCameraRig>();
                foreach (
                    Passerby npc in Object.FindObjectsByType<Passerby>(FindObjectsSortMode.None)
                )
                    npc.IsApproachAllowed = false;
                WeatherPresenter weather = Object.FindFirstObjectByType<WeatherPresenter>();
                if (weather != null)
                    weather.ShowTime(13 * 60);
                switch (stage++)
                {
                    case 0:
                        origin = new Pose(player.transform.position, player.transform.rotation);
                        Record("start", streaming);
                        Capture(camera.GetComponent<Camera>(), "01-home-start", 1920, 1080);
                        player.Teleport(new Vector3(5, .15f, 61), Quaternion.identity);
                        camera.SnapBehindTarget();
                        pending = streaming.RefreshNowAsync();
                        break;
                    case 1:
                        Record("north", streaming);
                        Capture(camera.GetComponent<Camera>(), "02-north", 1920, 1080);
                        player.Teleport(origin.position, origin.rotation);
                        camera.SnapBehindTarget();
                        pending = streaming.RefreshNowAsync();
                        break;
                    case 2:
                        Record("returned", streaming);
                        Capture(camera.GetComponent<Camera>(), "03-returned", 1920, 1080);
                        Capture(camera.GetComponent<Camera>(), "03-returned-mobile", 1280, 720);
                        if (weather != null)
                            weather.ShowTime(0);
                        Capture(camera.GetComponent<Camera>(), "03-night", 1920, 1080);
                        SpaceTravel.SetLocked(false);
                        if (!SpaceTravel.TryTravel("CafeScene", "TownDoor"))
                            throw new Exception("카페 이동 거절");
                        break;
                    case 3:
                        if (SceneManager.GetActiveScene().name != "CafeScene")
                        {
                            stage--;
                            return;
                        }
                        Record("cafe", null);
                        if (AssetBundle.GetAllLoadedAssetBundles().Any())
                            throw new Exception("마을을 떠난 뒤에도 Town 번들이 남았습니다.");
                        Capture(camera.GetComponent<Camera>(), "04-cafe", 1920, 1080);
                        if (!SpaceTravel.TryTravel("TownScene", "CafeDoor"))
                            throw new Exception("마을 복귀 거절");
                        break;
                    case 4:
                        if (SceneManager.GetActiveScene().name != "TownScene")
                        {
                            stage--;
                            return;
                        }
                        Record("reentered", streaming);
                        Capture(camera.GetComponent<Camera>(), "05-reentered", 1920, 1080);
                        Finish(true);
                        break;
                }
                next = EditorApplication.timeSinceStartup + 2;
            }
            catch (Exception error)
            {
                records.Add("FAIL " + error);
                Finish(false);
            }
        }

        private static void Record(string label, TownStreaming streaming) =>
            records.Add(
                label
                    + " chunks="
                    + (
                        streaming == null
                            ? "none"
                            : string.Join(",", streaming.LoadedPaths.OrderBy(path => path))
                    )
                    + " bundles="
                    + AssetBundle.GetAllLoadedAssetBundles().Count()
                    + " editorAllocatedBytes="
                    + Profiler.GetTotalAllocatedMemoryLong()
            );

        private static void Capture(Camera camera, string name, int width, int height)
        {
            Directory.CreateDirectory(Output);
            RenderTexture previous = camera.targetTexture;
            RenderTexture active = RenderTexture.active;
            var target = new RenderTexture(width, height, 24);
            var pixels = new Texture2D(width, height, TextureFormat.RGB24, false);
            try
            {
                camera.targetTexture = target;
                camera.Render();
                RenderTexture.active = target;
                pixels.ReadPixels(new Rect(0, 0, width, height), 0, 0);
                pixels.Apply();
                File.WriteAllBytes(Path.Combine(Output, name + ".png"), pixels.EncodeToPNG());
            }
            finally
            {
                camera.targetTexture = previous;
                RenderTexture.active = active;
                target.Release();
                Object.DestroyImmediate(target);
                Object.DestroyImmediate(pixels);
            }
        }

        private static void Finish(bool passed)
        {
            records.AddRange(errors);
            passed = passed && errors.Count == 0;
            records.Add(passed ? "PASS" : "FAIL");
            Directory.CreateDirectory(Output);
            File.WriteAllLines(Path.Combine(Output, "verification.txt"), records);
            SessionState.SetInt(Key, passed ? 2 : 3);
            EditorApplication.ExitPlaymode();
        }
    }
}
