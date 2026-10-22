using System;
using A305.EditorTools.Tripo;
using NUnit.Framework;
using UnityEditor;
using UnityEngine;
using Object = UnityEngine.Object;

namespace A305.Tripo.Tests
{
    public class TripoWorkbenchTests
    {
        [Test]
        public void Register_RequiresCurrentReviewAndPreservesOriginalAndExistingOutput()
        {
            const string folder = "Assets/Tests/TripoPublishFixture";
            System.IO.Directory.CreateDirectory(folder);
            AssetDatabase.Refresh();
            var source = GameObject.CreatePrimitive(PrimitiveType.Cube);
            try
            {
                var model = PrefabUtility.SaveAsPrefabAsset(source, folder + "/Source.prefab");
                var record = TripoWorkbenchAssets.CreateRecord(
                    model,
                    TripoAssetKind.Accessory,
                    TripoAttachmentKind.Rigid,
                    folder
                );
                string path = folder + "/Reviewed.prefab";
                Assert.Throws<InvalidOperationException>(() =>
                    TripoWorkbench.Register(record, path)
                );
                var report = TripoWorkbench.Validate(record);
                Assert.That(report.Errors, Is.Empty);
                record.revision.visuallyApproved = true;
                record.uniformScale = 1.1f;
                Assert.Throws<InvalidOperationException>(() =>
                    TripoWorkbench.Register(record, path)
                );
                TripoWorkbench.Validate(record);
                record.revision.visuallyApproved = true;
                GameObject published = TripoWorkbench.Register(record, path);
                Assert.That(published, Is.Not.Null);
                Assert.That(published.transform.localScale, Is.EqualTo(Vector3.one * 1.1f));
                Assert.That(model.transform.localScale, Is.EqualTo(Vector3.one));
                Assert.Throws<InvalidOperationException>(() =>
                    TripoWorkbench.Register(record, path)
                );
                Assert.That(record.registeredPrefabPath, Is.EqualTo(path));
            }
            finally
            {
                Object.DestroyImmediate(source);
                AssetDatabase.DeleteAsset(folder);
            }
        }
    }
}
