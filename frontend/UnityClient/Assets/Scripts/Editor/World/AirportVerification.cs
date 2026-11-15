using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using A305.Npc;
using A305.Player;
using A305.Tutorial;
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
    public static class AirportVerification
    {
        private const string Key = "A305.AirportVerification";
        private static readonly string[] Tour =
        {
            "TownScene",
            "AirportTerminalScene",
            "AirportSecurityScene",
            "AirportGateLoungeScene",
            "AirportConcourseScene",
            "AircraftCabinScene",
            "AirportConcourseScene",
            "AirportGateLoungeScene",
            "AirportSecurityScene",
            "AirportTerminalScene",
            "TownScene",
        };
        private static readonly List<string> records = new List<string>();
        private static readonly List<string> errors = new List<string>();
        private static double started;
        private static double next;
        private static int stage;
        private static int roadCheckpoint;
        private static string Output =>
            Path.GetFullPath(Application.dataPath + "/../../../artifacts/airport-play");

        static AirportVerification()
        {
            Application.logMessageReceived += (message, stack, type) =>
            {
                if (
                    SessionState.GetInt(Key, 0) != 1
                    || (
                        type != LogType.Error && type != LogType.Exception && type != LogType.Assert
                    )
                )
                    return;
                if (message.StartsWith("Curl error 7:", StringComparison.Ordinal))
                    return;
                if (stack.Contains("UnityEditor.Search.SearchInit.IndexationOnStartup"))
                    records.Add("EDITOR_SEARCH_INDEX " + message);
                else
                    errors.Add(message + "\n" + stack);
            };
            EditorApplication.update += Update;
            EditorApplication.playModeStateChanged += state =>
            {
                if (SessionState.GetInt(Key, 0) == 0)
                    return;
                if (state == PlayModeStateChange.EnteredPlayMode)
                {
                    stage = 0;
                    roadCheckpoint = 0;
                    started = EditorApplication.timeSinceStartup;
                    next = started + 5;
                    records.Clear();
                    errors.Clear();
                    TutorialState.MarkFinishedOnServer();
                }
                if (state == PlayModeStateChange.EnteredEditMode)
                {
                    int status = SessionState.GetInt(Key, 0);
                    SessionState.EraseInt(Key);
                    if (Application.isBatchMode)
                        EditorApplication.Exit(status == 2 ? 0 : 1);
                }
            };
        }

        [MenuItem("Tools/A305/World/Verify Regional Airport")]
        public static void Run()
        {
            EditorSceneManager.OpenScene(TownProductionBuilder.ScenePath);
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
                if (EditorApplication.timeSinceStartup - started > 300)
                    throw new TimeoutException("공항 왕복 검수 시간 초과");
                if (SpaceTravel.IsTraveling || SpaceTravelCurtain.IsCoveringScreen)
                    return;
                if (SceneManager.GetActiveScene().name != Tour[stage])
                {
                    if (stage == 1 && SceneManager.GetActiveScene().name == "TownScene")
                    {
                        var walkingPlayer = Object.FindFirstObjectByType<PlayerMover>();
                        if (walkingPlayer.transform.position.y < -.5f)
                            throw new InvalidOperationException(
                                "공항 연결 도로 바닥에서 추락했습니다."
                            );
                        float[] checkpoints = { -24f, -48f, -72f, -88f };
                        if (
                            roadCheckpoint < checkpoints.Length
                            && walkingPlayer.transform.position.x < checkpoints[roadCheckpoint]
                        )
                        {
                            records.Add(
                                $"PASS continuous TownScene road x={walkingPlayer.transform.position.x:F1} loadedChunks={Object.FindFirstObjectByType<TownStreaming>().LoadedPaths.Count}"
                            );
                            Capture(Camera.main, "TownAirportRoad-" + roadCheckpoint, 1920, 1080);
                            roadCheckpoint++;
                        }
                        walkingPlayer
                            .GetComponent<CharacterController>()
                            .Move(new Vector3(-.08f, -.01f, 0));
                    }
                    if (stage == 1 && EditorApplication.timeSinceStartup > next + 90)
                        throw new InvalidOperationException(
                            "TownScene 연결 도로를 걸어 터미널 현관에 도달하지 못했습니다."
                        );
                    return;
                }
                var streaming = Object.FindFirstObjectByType<TownStreaming>();
                if (streaming != null && !streaming.IsReady)
                    return;
                if (streaming != null && streaming.LastError != null)
                    throw new InvalidOperationException(streaming.LastError);
                if (SceneManager.sceneCount != 1)
                    throw new InvalidOperationException("이전 씬이 남아 있습니다.");
                int bundles = AssetBundle.GetAllLoadedAssetBundles().Count();
                if (stage > 0 && stage < Tour.Length - 1 && bundles != 0)
                    throw new InvalidOperationException("공항 진입 후 Town 번들이 남아 있습니다.");
                records.Add(
                    $"{Tour[stage]} scenes=1 bundles={bundles} editorAllocatedBytes={Profiler.GetTotalAllocatedMemoryLong()}"
                );
                if (stage == 0)
                {
                    SpaceTravel.SetLocked(false);
                    var player = Object.FindFirstObjectByType<PlayerMover>();
                    player.Teleport(new Vector3(-10, .1f, 10), Quaternion.Euler(0, 270, 0));
                    player.CameraRig.SnapView(270);
                    Physics.SyncTransforms();
                    player.GetComponent<CharacterController>().Move(new Vector3(-1, -.01f, 0));
                    stage = 1;
                    next = EditorApplication.timeSinceStartup + 1;
                    return;
                }
                if (stage == 1 && roadCheckpoint != 4)
                    throw new InvalidOperationException(
                        "터미널 현관에 도달하기 전에 씬이 전환됐습니다."
                    );
                if (stage == 2)
                {
                    var player = Object.FindFirstObjectByType<PlayerMover>();
                    player.Teleport(new Vector3(2, .05f, 6), Quaternion.identity);
                    Physics.SyncTransforms();
                    var controller = player.GetComponent<CharacterController>();
                    for (int step = 0; step < 60; step++)
                        controller.Move(new Vector3(0, -.01f, .1f));
                    if (player.transform.position.z < 11.5f)
                        throw new InvalidOperationException("보안 검색문 통행이 막혔습니다.");
                    records.Add("PASS security gate passage");
                    player.Teleport(new Vector3(5, .05f, 7), Quaternion.identity);
                    Physics.SyncTransforms();
                    for (int step = 0; step < 40; step++)
                        controller.Move(new Vector3(0, -.01f, .1f));
                    if (player.transform.position.z > 8.9f)
                        throw new InvalidOperationException("검색 구역 옆으로 우회할 수 있습니다.");
                    records.Add("PASS security boundary blocks bypass");
                }
                if (stage > 0 && stage <= Tour.Length / 2)
                    CaptureScene(stage);
                if (stage == Tour.Length - 1)
                {
                    Finish(true);
                    return;
                }
                int destination = stage + 1;
                string door =
                    destination <= Tour.Length / 2 ? "BackDoor"
                    : destination == Tour.Length - 1 ? "AirportDoor"
                    : "NextDoor";
                if (!SpaceTravel.TryTravel(Tour[destination], door))
                    throw new InvalidOperationException("공항 씬 전환 거절: " + Tour[destination]);
                stage++;
                next = EditorApplication.timeSinceStartup + 3;
            }
            catch (Exception error)
            {
                records.Add("FAIL " + error);
                Finish(false);
            }
        }

        private static void CaptureScene(int index)
        {
            if (index == 1)
            {
                var guide = Object.FindFirstObjectByType<AirportNoticeNpc>();
                if (guide == null)
                    throw new InvalidOperationException("공항 고정 안내원 누락");
                guide.ShowNotice();
                var notice = Object.FindFirstObjectByType<HudNoticeView>();
                if (!notice.IsShowing || notice.Message != AirportNoticeNpc.Message)
                    throw new InvalidOperationException("공항 고정 안내 표시 실패");
                records.Add("PASS fixed airport notice without AI dialogue");
            }
            var rig = Object.FindFirstObjectByType<PlayerCameraRig>();
            rig.enabled = false;
            Camera camera = rig.GetComponent<Camera>();
            Vector3 position =
                index == 1 ? new Vector3(8, 1.9f, 2)
                : index == 2 ? new Vector3(5, 2.2f, 2)
                : index == 3 ? new Vector3(-8, 2.4f, 3)
                : index == 4 ? new Vector3(1.7f, 2.5f, 4)
                : new Vector3(0, 2.2f, 3);
            Vector3 target =
                index == 1 ? new Vector3(0, 1.4f, 11)
                : index == 2 ? new Vector3(0, 1.4f, 10)
                : index == 3 ? new Vector3(2, 1.4f, 18)
                : index == 4 ? new Vector3(7, 2, 20)
                : new Vector3(0, 1.5f, 20);
            camera.transform.SetPositionAndRotation(
                position,
                Quaternion.LookRotation(target - position)
            );
            camera.fieldOfView = 68;
            Capture(camera, Tour[index], 1920, 1080);
            Capture(camera, Tour[index] + "-mobile", 1280, 720);
            if (index == 5)
            {
                camera.fieldOfView = 50;
                camera.transform.SetPositionAndRotation(
                    new Vector3(0, 1.3f, -.6f),
                    Quaternion.LookRotation(new Vector3(1.8f, -.3f, 2.6f))
                );
                Capture(camera, "FlightAttendant", 1080, 1080);
                camera.transform.SetPositionAndRotation(
                    new Vector3(-1.5f, 1.2f, 23),
                    Quaternion.LookRotation(new Vector3(0, -.2f, -2.5f))
                );
                Capture(camera, "Captain", 1080, 1080);
            }
        }

        private static void Capture(Camera camera, string name, int width, int height)
        {
            Directory.CreateDirectory(Output);
            var target = new RenderTexture(width, height, 24);
            var pixels = new Texture2D(width, height, TextureFormat.RGB24, false);
            RenderTexture previous = camera.targetTexture;
            RenderTexture active = RenderTexture.active;
            try
            {
                camera.targetTexture = target;
                camera.Render();
                RenderTexture.active = target;
                pixels.ReadPixels(new Rect(0, 0, width, height), 0, 0);
                pixels.Apply();
                File.WriteAllBytes(Output + "/" + name + ".png", pixels.EncodeToPNG());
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
            File.WriteAllLines(Output + "/verification.txt", records);
            SessionState.SetInt(Key, passed ? 2 : 3);
            EditorApplication.ExitPlaymode();
        }
    }
}
