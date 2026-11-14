using NUnit.Framework;
using UnityEngine;

namespace A305.World.Tests
{
    public class TownChunkBindingTests
    {
        [Test]
        public void DistrictUnload_RemovesGeometryAndMaterialReferencesAndShowsDistantShape()
        {
            var root = new GameObject("Chunk");
            var surface = new GameObject(
                "Surface",
                typeof(MeshFilter),
                typeof(MeshRenderer),
                typeof(MeshCollider)
            );
            surface.transform.SetParent(root.transform);
            var proxy = new GameObject("DistantShape");
            proxy.transform.SetParent(root.transform);
            var mesh = new Mesh();
            var material = new Material(Shader.Find("Universal Render Pipeline/Lit"));
            var data = ScriptableObject.CreateInstance<TownChunkData>();
            try
            {
                data.Configure(
                    new[]
                    {
                        new TownChunkData.Surface { mesh = mesh, materials = new[] { material } },
                    },
                    new Mesh[] { null }
                );
                var filter = surface.GetComponent<MeshFilter>();
                var renderer = surface.GetComponent<MeshRenderer>();
                var binding = root.AddComponent<TownChunkBinding>();
                binding.Configure(
                    "district",
                    new Bounds(),
                    new[] { filter },
                    new[] { renderer },
                    new[] { surface.GetComponent<MeshCollider>() },
                    proxy
                );
                binding.Apply(data);
                Assert.That(filter.sharedMesh, Is.SameAs(mesh));
                Assert.That(renderer.sharedMaterial, Is.SameAs(material));
                Assert.That(proxy.activeSelf, Is.False);
                binding.Release();
                Assert.That(filter.sharedMesh, Is.Null);
                Assert.That(renderer.sharedMaterials, Is.Empty);
                Assert.That(surface.GetComponent<MeshCollider>().sharedMesh, Is.Null);
                Assert.That(proxy.activeSelf, Is.True);
            }
            finally
            {
                Object.DestroyImmediate(root);
                Object.DestroyImmediate(data);
                Object.DestroyImmediate(material);
                Object.DestroyImmediate(mesh);
            }
        }
    }
}
