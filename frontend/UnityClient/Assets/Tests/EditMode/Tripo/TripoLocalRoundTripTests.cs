using System;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using A305.EditorTools.Tripo;
using NUnit.Framework;
using UnityEditor;
using UnityEngine;

namespace A305.Tripo.Tests
{
    public class TripoLocalRoundTripTests
    {
        [Serializable]
        private class Result
        {
            public string source;
            public string[] initialErrors;
            public string[] roundTripErrors;
            public string[] manualChecks;
            public int bonesBefore;
            public int bonesAfter;
            public int shapesBefore;
            public int shapesAfter;
            public string[] socketProbeErrors;
            public bool sourceUnchanged;
            public bool activeUnchanged;
            public bool automaticallyApproved;
        }

        [Test, Category("LocalModelIntegration")]
        public async Task LocalFbx_BlenderRoundTrip_RechecksCandidateAndPreservesOriginal()
        {
            string source = Environment.GetEnvironmentVariable("TRIPO_REVIEW_MODEL");
            string executable = Environment.GetEnvironmentVariable("TRIPO_REVIEW_BLENDER");
            string output = Environment.GetEnvironmentVariable("TRIPO_REVIEW_OUTPUT");
            if (
                string.IsNullOrEmpty(source)
                || string.IsNullOrEmpty(executable)
                || string.IsNullOrEmpty(output)
            )
                Assert.Ignore(
                    "Supply local model, Blender and report paths to run without API or UI."
                );
            string folder = "Assets/Tests/TripoLocalRoundTrip_" + Guid.NewGuid().ToString("N");
            byte[] original = File.ReadAllBytes(source);
            Directory.CreateDirectory(output);
            try
            {
                var record = TripoLocalWorkflow.ImportLocalFbx(
                    source,
                    TripoAssetKind.Character,
                    TripoAttachmentKind.Skinned,
                    folder
                );
                string active = record.revision.activePath;
                Assert.That(
                    record.revision.validatedFingerprint,
                    Is.EqualTo(record.GetFingerprint())
                );
                byte[] activeBytes = File.ReadAllBytes(active);
                var before = AssetDatabase.LoadAssetAtPath<GameObject>(active);
                var beforeSkins = before.GetComponentsInChildren<SkinnedMeshRenderer>(true);
                var result = new Result
                {
                    source = source,
                    initialErrors = record.validationErrors.ToArray(),
                    bonesBefore = beforeSkins.Sum(skin => skin.bones.Length),
                    shapesBefore = beforeSkins.Sum(skin => skin.sharedMesh.blendShapeCount),
                };
                record.blenderSourcePath = Path.Combine(
                    output,
                    "Editable_" + Guid.NewGuid().ToString("N") + ".blend"
                );
                var bridge = new TripoBlenderBridge(executable);
                await bridge.PrepareAsync(
                    Path.GetFullPath(active),
                    record.blenderSourcePath,
                    CancellationToken.None
                );
                byte[] editable = File.ReadAllBytes(record.blenderSourcePath);
                var report = await TripoLocalWorkflow.ImportBlenderCandidateAsync(
                    record,
                    executable,
                    CancellationToken.None,
                    folder
                );
                var candidate = AssetDatabase.LoadAssetAtPath<GameObject>(record.ModelPath);
                var afterSkins = candidate.GetComponentsInChildren<SkinnedMeshRenderer>(true);
                Transform head = before
                    .GetComponentsInChildren<Transform>(true)
                    .FirstOrDefault(bone => bone.name == "Head");
                if (head != null)
                {
                    string headPath = AnimationUtility.CalculateTransformPath(
                        head,
                        before.transform
                    );
                    var slots = new[]
                    {
                        new TripoPartSlot
                        {
                            name = "LeftEarProbe",
                            bonePath = headPath,
                            position = Vector3.left * 0.02f,
                        },
                        new TripoPartSlot
                        {
                            name = "RightEarProbe",
                            bonePath = headPath,
                            position = Vector3.right * 0.02f,
                        },
                    };
                    result.socketProbeErrors = TripoRoundTripAudit
                        .Compare(before, candidate, slots, record.profile)
                        .Errors.ToArray();
                    record.parts.AddRange(slots);
                    report = TripoWorkbench.Validate(record);
                    Assert.That(report.Errors, Is.SupersetOf(result.socketProbeErrors));
                }
                result.roundTripErrors = report.Errors.ToArray();
                result.manualChecks = report.ManualChecks.ToArray();
                result.bonesAfter = afterSkins.Sum(skin => skin.bones.Length);
                result.shapesAfter = afterSkins.Sum(skin => skin.sharedMesh.blendShapeCount);
                result.sourceUnchanged = original.SequenceEqual(File.ReadAllBytes(source));
                result.activeUnchanged = activeBytes.SequenceEqual(File.ReadAllBytes(active));
                result.automaticallyApproved = record.revision.visuallyApproved;
                File.WriteAllText(
                    Path.Combine(output, "roundtrip.json"),
                    JsonUtility.ToJson(result, true)
                );
                Assert.That(result.sourceUnchanged && result.activeUnchanged, Is.True);
                Assert.That(File.ReadAllBytes(record.blenderSourcePath), Is.EqualTo(editable));
                Assert.That(record.revision.activePath, Is.EqualTo(active));
                Assert.That(result.automaticallyApproved, Is.False);
                Assert.That(
                    record.revision.validatedFingerprint,
                    Is.EqualTo(record.GetFingerprint())
                );
                Assert.That(result.bonesBefore, Is.GreaterThan(0));
                Assert.That(result.bonesAfter, Is.EqualTo(result.bonesBefore));
                Assert.That(result.shapesAfter, Is.EqualTo(result.shapesBefore));
                Assert.That(report.Errors, Has.None.Contains("재가져오기"));
                Assert.That(record.validationErrors, Is.EqualTo(report.Errors));
                Assert.Throws<InvalidOperationException>(() =>
                    record.revision.Apply(record.GetFingerprint())
                );
                TripoLocalWorkflow.DiscardCandidate(record);
                Assert.That(record.ModelPath, Is.EqualTo(active));
                Assert.That(record.revision.visuallyApproved, Is.False);
            }
            finally
            {
                AssetDatabase.DeleteAsset(folder);
            }
        }
    }
}
