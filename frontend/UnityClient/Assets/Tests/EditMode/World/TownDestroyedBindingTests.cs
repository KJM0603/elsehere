using System;
using System.Collections;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using NUnit.Framework;
using UnityEditor;
using UnityEngine;
using UnityEngine.TestTools;
using Object = UnityEngine.Object;

namespace A305.World.Tests
{
    public class TownDestroyedBindingTests
    {
        [UnityTest]
        public IEnumerator LocalBundle_DestroyedTargetStillReleasesItsAssets()
        {
            string folder = "Assets/__TownDestroyedTest_" + Guid.NewGuid().ToString("N");
            string output = Path.Combine(
                Path.GetTempPath(),
                "a305-town-destroyed-" + Guid.NewGuid().ToString("N")
            );
            AssetDatabase.CreateFolder("Assets", Path.GetFileName(folder));
            Directory.CreateDirectory(output);
            var root = new GameObject(
                "Chunk",
                typeof(MeshFilter),
                typeof(MeshRenderer),
                typeof(TownChunkBinding)
            );
            var data = ScriptableObject.CreateInstance<TownChunkData>();
            try
            {
                data.Configure(
                    new[] { new TownChunkData.Surface { materials = Array.Empty<Material>() } },
                    Array.Empty<Mesh>()
                );
                AssetDatabase.CreateAsset(data, folder + "/Data.asset");
                AssetDatabase.SaveAssets();
                Assert.That(
                    BuildPipeline.BuildAssetBundles(
                        output,
                        new[]
                        {
                            new AssetBundleBuild
                            {
                                assetBundleName = "destroyed_district",
                                assetNames = new[] { folder + "/Data.asset" },
                            },
                        },
                        BuildAssetBundleOptions.ChunkBasedCompression,
                        BuildTarget.StandaloneWindows64
                    ),
                    Is.Not.Null
                );
                TownChunkBinding binding = root.GetComponent<TownChunkBinding>();
                binding.Configure(
                    "destroyed_district",
                    new Bounds(),
                    new[] { root.GetComponent<MeshFilter>() },
                    new[] { root.GetComponent<MeshRenderer>() },
                    Array.Empty<MeshCollider>(),
                    null
                );
                var loader = new TownAssetBundleLoader(
                    new Uri(output + Path.DirectorySeparatorChar).AbsoluteUri,
                    new[] { binding },
                    false
                );
                Object.DestroyImmediate(root);
                Task loading = loader.LoadAsync("destroyed_district");
                while (!loading.IsCompleted)
                    yield return null;
                loading.GetAwaiter().GetResult();
                Task unloading = loader.UnloadAsync("destroyed_district");
                while (!unloading.IsCompleted)
                    yield return null;
                unloading.GetAwaiter().GetResult();
                Assert.That(
                    AssetBundle
                        .GetAllLoadedAssetBundles()
                        .Any(bundle => bundle.name == "destroyed_district"),
                    Is.False,
                    "씬이 먼저 사라져도 상세 번들을 남기지 않아야 합니다."
                );
            }
            finally
            {
                if (root != null)
                    Object.DestroyImmediate(root);
                AssetDatabase.DeleteAsset(folder);
            }
        }
    }
}
