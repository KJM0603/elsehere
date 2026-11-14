using System;
using System.Collections;
using System.IO;
using System.Threading.Tasks;
using NUnit.Framework;
using UnityEditor;
using UnityEngine;
using UnityEngine.TestTools;
using Object = UnityEngine.Object;

namespace A305.World.Tests
{
    public class TownAssetBundleLoaderTests
    {
        [UnityTest]
        public IEnumerator LocalBundle_LoadsAndDestroysOwnedAssetsWhenUnloaded()
        {
            string folder = "Assets/__TownBundleTest_" + Guid.NewGuid().ToString("N");
            string output = Path.Combine(
                Path.GetTempPath(),
                "a305-town-bundle-" + Guid.NewGuid().ToString("N")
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
            var mesh = new Mesh
            {
                vertices = new[] { Vector3.zero, Vector3.right, Vector3.up },
                triangles = new[] { 0, 1, 2 },
            };
            var material = new Material(Shader.Find("Universal Render Pipeline/Lit"));
            try
            {
                AssetDatabase.CreateAsset(mesh, folder + "/Mesh.asset");
                AssetDatabase.CreateAsset(material, folder + "/Material.mat");
                data.Configure(
                    new[]
                    {
                        new TownChunkData.Surface { mesh = mesh, materials = new[] { material } },
                    },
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
                                assetBundleName = "district",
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
                    "district",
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
                Task loading = loader.LoadAsync("district");
                while (!loading.IsCompleted)
                    yield return null;
                loading.GetAwaiter().GetResult();
                Material ownedMaterial = root.GetComponent<MeshRenderer>().sharedMaterial;
                Assert.That(ownedMaterial, Is.Not.Null);
                Assert.That(ownedMaterial, Is.Not.SameAs(material));
                Task unloading = loader.UnloadAsync("district");
                while (!unloading.IsCompleted)
                    yield return null;
                unloading.GetAwaiter().GetResult();
                Assert.That(root.GetComponent<MeshFilter>().sharedMesh, Is.Null);
                Assert.That(
                    ownedMaterial == null,
                    Is.True,
                    "번들이 소유한 재질은 실제로 파괴되어야 합니다."
                );
                Assert.That(material != null, Is.True, "원본 제작 에셋은 보존해야 합니다.");
            }
            finally
            {
                Object.DestroyImmediate(root);
                AssetDatabase.DeleteAsset(folder);
            }
        }
    }
}
