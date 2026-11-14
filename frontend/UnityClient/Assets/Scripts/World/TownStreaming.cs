using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using A305.Weather;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace A305.World
{
    /// <summary>씬에는 논리·충돌 연결과 빈 렌더러만 두고, 근처 구역의 상세 자산을 별도로 불러온다.</summary>
    public sealed class TownStreaming : MonoBehaviour
    {
        private static Task previousSceneRelease = Task.CompletedTask;

        [SerializeField]
        private TownStreamingSettings settings;

        [SerializeField]
        private Transform player;

        [SerializeField]
        private TownChunkBinding[] chunks;
        private TownChunkStreamer streamer;
        private TownAssetBundleLoader loader;
        private Task refresh;
        private Task stopping;
        private float nextRefresh;
        public bool IsReady { get; private set; }
        public string LastError { get; private set; }
        public IReadOnlyCollection<string> LoadedPaths =>
            streamer?.LoadedPaths ?? Array.Empty<string>();

        public void Configure(
            TownStreamingSettings settings,
            Transform player,
            TownChunkBinding[] chunks
        )
        {
            this.settings = settings;
            this.player = player;
            this.chunks = chunks;
        }

        private IEnumerator Start()
        {
            // SpaceArrival.Start가 출입구 앞으로 옮긴 뒤 그 위치 주변을 준비한다.
            yield return null;
            // 외부의 LoadScene(Single)·Editor 중단으로 먼저 파괴된 마을의 비동기 정리를 기다린다.
            while (!previousSceneRelease.IsCompleted)
                yield return null;
            if (stopping != null)
                yield break;
            WeatherPresenter weather = gameObject
                .scene.GetRootGameObjects()
                .SelectMany(root => root.GetComponentsInChildren<WeatherPresenter>(true))
                .FirstOrDefault();
            loader = new TownAssetBundleLoader(
                BundleUrl(),
                chunks,
                settings.SharedBundle,
                () =>
                {
                    if (weather != null)
                        weather.BeforeStreamedAssetsChange();
                },
                () =>
                {
                    if (weather != null)
                        weather.AfterStreamedAssetsChange();
                }
            );
            streamer = new TownChunkStreamer(
                chunks.Select(chunk => chunk.BundleName).ToArray(),
                chunks.Select(chunk => chunk.Bounds).ToArray(),
                settings.LoadDistanceMeters,
                settings.UnloadDistanceMeters,
                loader
            );
            refresh = RefreshAsync();
        }

        private void Update()
        {
            if (
                streamer == null
                || stopping != null
                || !isActiveAndEnabled
                || Time.unscaledTime < nextRefresh
                || (refresh != null && !refresh.IsCompleted)
            )
                return;
            nextRefresh = Time.unscaledTime + settings.RefreshIntervalSeconds;
            refresh = RefreshAsync();
        }

        private async Task RefreshAsync()
        {
            try
            {
                await streamer.RefreshAsync(player.position);
                LastError = null;
            }
            catch (Exception error)
            {
                LastError = error.Message;
                Debug.LogError(error, this);
            }
            finally
            {
                IsReady = true;
            }
        }

        public Task RefreshNowAsync()
        {
            refresh = RefreshAsync();
            return refresh;
        }

        public Task StopAsync() => stopping ?? (stopping = StopCoreAsync());

        private async Task StopCoreAsync()
        {
            if (streamer == null)
                return;
            await streamer.StopAsync();
            await loader.ReleaseSharedAsync();
            await loader.ReleaseUnusedAssetsAsync();
        }

        private async void OnDestroy()
        {
            Task release = StopAsync();
            previousSceneRelease = Task.WhenAll(previousSceneRelease, release);
            try
            {
                await release;
            }
            catch (Exception error)
            {
                Debug.LogException(error);
            }
        }

        public static Task ReleaseSceneAsync(Scene scene) =>
            Task.WhenAll(
                scene
                    .GetRootGameObjects()
                    .SelectMany(root => root.GetComponentsInChildren<TownStreaming>(true))
                    .Select(item => item.StopAsync())
            );

        private string BundleUrl()
        {
#if UNITY_EDITOR
            string root = Path.GetFullPath(
                Path.Combine(Application.dataPath, "../Library/TownStreaming/StandaloneWindows64")
            );
            return new Uri(root + "/" + settings.Revision).AbsoluteUri;
#else
            string platform;
            if (Application.platform == RuntimePlatform.WebGLPlayer)
            {
                // 웹 로더와 같은 조건: DXT를 못 읽고 ASTC를 읽을 때만 ASTC 데이터를 쓴다.
                bool astc =
                    !SystemInfo.SupportsTextureFormat(TextureFormat.DXT5)
                    && SystemInfo.SupportsTextureFormat(TextureFormat.ASTC_6x6);
                platform = astc ? "WebGL_ASTC" : "WebGL_Generic";
            }
            else
                platform = "StandaloneWindows64";
            string path =
                Application.streamingAssetsPath
                + "/TownStreaming/"
                + platform
                + "/"
                + settings.Revision;
            return path.Contains("://") ? path : new Uri(path).AbsoluteUri;
#endif
        }
    }
}
