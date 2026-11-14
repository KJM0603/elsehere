using System.Collections.Generic;
using System.Threading.Tasks;
using NUnit.Framework;
using UnityEngine;

namespace A305.World.Tests
{
    public class TownChunkStreamerTests
    {
        [Test]
        public async Task FirstVisit_LoadsNearbyChunkWithoutLoadingDistantAssets()
        {
            var loader = new RecordingLoader();
            var streamer = Create(loader);
            await streamer.RefreshAsync(Vector3.zero);
            Assert.That(loader.Loaded, Is.EqualTo(new[] { "Near" }));
            Assert.That(streamer.LoadedPaths, Is.EquivalentTo(new[] { "Near" }));
        }

        private static TownChunkStreamer Create(RecordingLoader loader) =>
            new TownChunkStreamer(
                new[] { "Near", "Far" },
                new[]
                {
                    new Bounds(Vector3.zero, Vector3.one * 16),
                    new Bounds(new Vector3(0, 0, 100), Vector3.one * 16),
                },
                24,
                40,
                loader
            );

        [Test]
        public async Task MovingToAnotherDistrict_ReleasesOldAssetsBeforeLoadingNewDetails()
        {
            var loader = new RecordingLoader();
            var streamer = Create(loader);
            await streamer.RefreshAsync(Vector3.zero);
            loader.Calls.Clear();
            await streamer.RefreshAsync(new Vector3(0, 0, 100));
            Assert.That(loader.Calls, Is.EqualTo(new[] { "unload:Near", "release", "load:Far" }));
            Assert.That(streamer.LoadedPaths, Is.EquivalentTo(new[] { "Far" }));
        }

        [Test]
        public async Task LeavingTown_ReleasesLoadedAssetsAndDoesNotLoadAgain()
        {
            var loader = new RecordingLoader();
            var streamer = Create(loader);
            await streamer.RefreshAsync(Vector3.zero);
            loader.Calls.Clear();
            await streamer.StopAsync();
            await streamer.RefreshAsync(new Vector3(0, 0, 100));
            Assert.That(loader.Calls, Is.EqualTo(new[] { "unload:Near", "release" }));
            Assert.That(streamer.LoadedPaths, Is.Empty);
        }

        [Test]
        public async Task LeavingDuringDownload_WaitsAndReleasesTheLateResult()
        {
            var loader = new RecordingLoader { PendingLoad = new TaskCompletionSource<bool>() };
            var streamer = Create(loader);
            Task loading = streamer.RefreshAsync(Vector3.zero);
            Task stopping = streamer.StopAsync();
            loader.PendingLoad.SetResult(true);
            await Task.WhenAll(loading, stopping);
            Assert.That(streamer.LoadedPaths, Is.Empty);
            Assert.That(loader.Calls, Is.EqualTo(new[] { "load:Near", "unload:Near", "release" }));
        }

        private sealed class RecordingLoader : ITownChunkLoader
        {
            public TaskCompletionSource<bool> PendingLoad;
            public readonly List<string> Loaded = new List<string>();
            public readonly List<string> Calls = new List<string>();

            public Task LoadAsync(string path)
            {
                Loaded.Add(path);
                Calls.Add("load:" + path);
                return PendingLoad?.Task ?? Task.CompletedTask;
            }

            public Task UnloadAsync(string path)
            {
                Calls.Add("unload:" + path);
                return Task.CompletedTask;
            }

            public Task ReleaseUnusedAssetsAsync()
            {
                Calls.Add("release");
                return Task.CompletedTask;
            }
        }
    }
}
