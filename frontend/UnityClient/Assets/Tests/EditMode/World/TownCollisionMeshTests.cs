using A305.EditorTools.World;
using NUnit.Framework;
using UnityEditor;
using UnityEngine;

namespace A305.World.Tests
{
    public class TownCollisionMeshTests
    {
        [Test]
        public void ReadOnlyImportedMesh_CollisionCopyKeepsReadableVerticesWithoutChangingOriginal()
        {
            var source = new Mesh
            {
                vertices = new[] { Vector3.zero, Vector3.right, Vector3.up },
                triangles = new[] { 0, 1, 2 },
            };
            var serialized = new SerializedObject(source);
            serialized.FindProperty("m_IsReadable").boolValue = false;
            serialized.ApplyModifiedPropertiesWithoutUndo();
            Mesh copy = null;
            try
            {
                copy = TownStreamingBuilder.CreateCollisionCopy(source);
                Assert.That(copy, Is.Not.SameAs(source));
                Assert.That(copy.isReadable, Is.True);
                Assert.That(copy.vertices, Has.Length.EqualTo(3));
                Assert.That(source.isReadable, Is.False);
            }
            finally
            {
                if (copy != source)
                    Object.DestroyImmediate(copy);
                Object.DestroyImmediate(source);
            }
        }
    }
}
