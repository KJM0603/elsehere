using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using UnityEngine;

namespace A305.World
{
    public interface ITownChunkLoader
    {
        Task LoadAsync(string path);
        Task UnloadAsync(string path);
        Task ReleaseUnusedAssetsAsync();
    }

    public sealed class TownChunkStreamer
    {
        private readonly string[] paths;
        private readonly Bounds[] bounds;
        private readonly float loadDistance;
        private readonly float unloadDistance;
        private readonly ITownChunkLoader loader;
        private readonly HashSet<string> loaded = new HashSet<string>();
        private bool stopped;
        private readonly SemaphoreSlim operation = new SemaphoreSlim(1, 1);
        private Task stopTask;

        public TownChunkStreamer(
            string[] paths,
            Bounds[] bounds,
            float loadDistance,
            float unloadDistance,
            ITownChunkLoader loader
        )
        {
            this.paths = paths;
            this.bounds = bounds;
            this.loadDistance = loadDistance;
            this.unloadDistance = unloadDistance;
            this.loader = loader;
        }

        public IReadOnlyCollection<string> LoadedPaths => new List<string>(loaded);

        public Task StopAsync()
        {
            stopped = true;
            return stopTask ?? (stopTask = StopCoreAsync());
        }

        private async Task StopCoreAsync()
        {
            await operation.WaitAsync();
            try
            {
                foreach (string path in new List<string>(loaded))
                {
                    await loader.UnloadAsync(path);
                    loaded.Remove(path);
                }
                await loader.ReleaseUnusedAssetsAsync();
            }
            finally
            {
                operation.Release();
            }
        }

        public async Task RefreshAsync(Vector3 player)
        {
            await operation.WaitAsync();
            try
            {
                if (!stopped)
                    await RefreshCoreAsync(player);
            }
            finally
            {
                operation.Release();
            }
        }

        private async Task RefreshCoreAsync(Vector3 player)
        {
            bool released = false;
            for (int index = 0; index < paths.Length && !stopped; index++)
            {
                string path = paths[index];
                if (
                    loaded.Contains(path)
                    && !TownChunkRange.ShouldLoad(
                        bounds[index],
                        player,
                        true,
                        loadDistance,
                        unloadDistance
                    )
                )
                {
                    await loader.UnloadAsync(path);
                    loaded.Remove(path);
                    released = true;
                }
            }
            if (released)
                await loader.ReleaseUnusedAssetsAsync();

            for (int index = 0; index < paths.Length && !stopped; index++)
            {
                string path = paths[index];
                if (
                    !loaded.Contains(path)
                    && TownChunkRange.ShouldLoad(
                        bounds[index],
                        player,
                        false,
                        loadDistance,
                        unloadDistance
                    )
                )
                {
                    await loader.LoadAsync(path);
                    loaded.Add(path);
                }
            }
        }
    }
}
