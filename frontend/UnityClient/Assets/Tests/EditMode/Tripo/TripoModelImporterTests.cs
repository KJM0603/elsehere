using System;
using System.IO;
using A305.EditorTools.Tripo;
using NUnit.Framework;

namespace A305.Tripo.Tests
{
    public class TripoModelImporterTests
    {
        [Test]
        public void CopySource_CopiesOnceAndPreservesExistingSourceOnRetry()
        {
            string directory = Path.Combine(
                Path.GetTempPath(),
                "tripo-import-" + Guid.NewGuid().ToString("N")
            );
            Directory.CreateDirectory(directory);
            string source = Path.Combine(directory, "download.fbx");
            string destination = Path.Combine(directory, "art", "source.fbx");
            try
            {
                File.WriteAllText(source, "original");
                Assert.That(TripoModelImporter.CopySource(source, destination), Is.True);
                Assert.That(File.ReadAllText(destination), Is.EqualTo("original"));
                File.WriteAllText(source, "replacement");
                Assert.That(TripoModelImporter.CopySource(source, destination), Is.False);
                Assert.That(File.ReadAllText(destination), Is.EqualTo("original"));
            }
            finally
            {
                Directory.Delete(directory, true);
            }
        }
    }
}
