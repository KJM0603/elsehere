using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using UnityEngine;
using UnityEngine.Networking;

namespace A305.World
{
    public sealed class TownAssetBundleLoader : ITownChunkLoader
    {
        private readonly string baseUrl;
        private readonly Dictionary<string, TownChunkBinding> chunks;
        private readonly Dictionary<string, AssetBundle> loaded =
            new Dictionary<string, AssetBundle>();
        private readonly bool hasSharedBundle;
        private readonly Action beforeChange;
        private readonly Action afterChange;
        private AssetBundle shared;

        public TownAssetBundleLoader(
            string baseUrl,
            IEnumerable<TownChunkBinding> chunks,
            bool sharedBundle,
            Action beforeChange = null,
            Action afterChange = null
        )
        {
            this.baseUrl = baseUrl.TrimEnd('/');
            this.chunks = chunks.ToDictionary(chunk => chunk.BundleName);
            hasSharedBundle = sharedBundle;
            this.beforeChange = beforeChange;
            this.afterChange = afterChange;
        }

        public async Task LoadAsync(string path)
        {
            if (loaded.ContainsKey(path))
                return;
            if (hasSharedBundle && shared == null)
                shared = await ReadBundleAsync("town_shared");
            AssetBundle bundle = await ReadBundleAsync(path);
            try
            {
                AssetBundleRequest request = bundle.LoadAllAssetsAsync<TownChunkData>();
                await WaitAsync(request);
                TownChunkData data = request.allAssets.OfType<TownChunkData>().Single();
                beforeChange?.Invoke();
                if (chunks[path] != null)
                    chunks[path].Apply(data);
                afterChange?.Invoke();
                loaded.Add(path, bundle);
            }
            catch
            {
                if (chunks[path] != null)
                    chunks[path].Release();
                afterChange?.Invoke();
                await WaitAsync(bundle.UnloadAsync(true));
                throw;
            }
        }

        public async Task UnloadAsync(string path)
        {
            if (!loaded.TryGetValue(path, out AssetBundle bundle))
                return;
            beforeChange?.Invoke();
            if (chunks[path] != null)
                chunks[path].Release();
            afterChange?.Invoke();
            await WaitAsync(bundle.UnloadAsync(true));
            loaded.Remove(path);
        }

        public Task ReleaseUnusedAssetsAsync() => WaitAsync(Resources.UnloadUnusedAssets());

        public async Task ReleaseSharedAsync()
        {
            if (shared == null)
                return;
            await WaitAsync(shared.UnloadAsync(true));
            shared = null;
        }

        private async Task<AssetBundle> ReadBundleAsync(string path)
        {
            using (
                UnityWebRequest request = UnityWebRequestAssetBundle.GetAssetBundle(
                    baseUrl + "/" + path
                )
            )
            {
                request.timeout = 30;
                await WaitAsync(request.SendWebRequest());
                if (request.result != UnityWebRequest.Result.Success)
                    throw new IOException(
                        $"마을 청크 {path}를 불러오지 못했습니다: {request.error}"
                    );
                AssetBundle result = DownloadHandlerAssetBundle.GetContent(request);
                if (result == null)
                    throw new IOException($"마을 청크 {path}에 유효한 AssetBundle이 없습니다.");
                return result;
            }
        }

        public static Task WaitAsync(AsyncOperation operation)
        {
            if (operation.isDone)
                return Task.CompletedTask;
            var completion = new TaskCompletionSource<bool>();
            operation.completed += _ => completion.TrySetResult(true);
            return completion.Task;
        }
    }
}
