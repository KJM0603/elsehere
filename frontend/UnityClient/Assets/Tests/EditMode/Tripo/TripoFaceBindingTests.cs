using A305.EditorTools.Tripo;
using NUnit.Framework;
using UnityEngine;

namespace A305.Tripo.Tests
{
    public class TripoFaceBindingTests
    {
        [Test]
        public void Binding_ReimportedMissingShape_IsReportedInsteadOfDrivingWrongIndex()
        {
            var model = new GameObject("Face");
            var skin = model.AddComponent<SkinnedMeshRenderer>();
            var mesh = new Mesh
            {
                vertices = new[] { Vector3.zero, Vector3.right, Vector3.up },
                triangles = new[] { 0, 1, 2 },
            };
            mesh.AddBlendShapeFrame(
                "mouthSmileLeft",
                100f,
                new[] { Vector3.up * 0.1f, Vector3.zero, Vector3.zero },
                new Vector3[3],
                new Vector3[3]
            );
            skin.sharedMesh = mesh;
            try
            {
                var bindings = TripoFaceBindings.Discover(model);
                Assert.That(bindings.Count, Is.EqualTo(29));
                var smile = bindings.Find(binding => binding.control == "mouthSmileLeft");
                Assert.That(smile.shapeName, Is.EqualTo("mouthSmileLeft"));
                var weights = TripoFacePreview.Mix("Smile", "SIL", 0f, 0f);
                TripoFaceBindings.Apply(model, bindings, weights);
                Assert.That(skin.GetBlendShapeWeight(0), Is.EqualTo(40f));
                mesh.ClearBlendShapes();
                var errors = TripoFaceBindings.Validate(model, bindings);
                Assert.That(errors, Has.Some.Contains("mouthSmileLeft"));
            }
            finally
            {
                Object.DestroyImmediate(model);
                Object.DestroyImmediate(mesh);
            }
        }
    }
}
