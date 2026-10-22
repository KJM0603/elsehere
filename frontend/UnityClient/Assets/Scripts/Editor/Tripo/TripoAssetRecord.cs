using System.Globalization;
using UnityEditor;
using UnityEngine;

namespace A305.EditorTools.Tripo
{
    public sealed class TripoAssetRecord : ScriptableObject
    {
        public GameObject sourceModel;
        public TripoValidationProfile profile;
        public TripoAssetKind kind;
        public TripoAttachmentKind attachment;
        public float uniformScale = 1f;
        public string blenderSourcePath;
        public TripoRevision revision = new TripoRevision();

        public string ModelPath =>
            string.IsNullOrEmpty(revision.candidatePath)
                ? revision.activePath
                : revision.candidatePath;

        public string GetFingerprint()
        {
            string modelPath = ModelPath ?? "";
            string modelHash = string.IsNullOrEmpty(modelPath)
                ? ""
                : AssetDatabase.GetAssetDependencyHash(modelPath).ToString();
            string settings = profile == null ? "missing-profile" : JsonUtility.ToJson(profile);
            return Hash128
                .Compute(
                    modelPath
                        + "\n"
                        + modelHash
                        + "\n"
                        + settings
                        + "\n"
                        + kind
                        + "\n"
                        + attachment
                        + "\n"
                        + uniformScale.ToString("R", CultureInfo.InvariantCulture)
                )
                .ToString();
        }
    }
}
