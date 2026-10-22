using System.Collections.Generic;
using UnityEngine;

namespace A305.EditorTools.Tripo
{
    public enum TripoAssetKind
    {
        Character,
        Hair,
        Clothing,
        Accessory,
    }

    public enum TripoAttachmentKind
    {
        Rigid,
        Skinned,
        FaceSurface,
    }

    public sealed class TripoAuditReport
    {
        public readonly List<string> Errors = new List<string>();
        public readonly List<string> ManualChecks = new List<string>();
        public bool Passed => Errors.Count == 0;
    }

    public static class TripoAssetAudit
    {
        public static TripoAuditReport Inspect(
            GameObject model,
            TripoAssetKind kind,
            TripoAttachmentKind attachment,
            TripoValidationProfile profile
        )
        {
            var report = new TripoAuditReport();
            bool hasMesh = false;
            foreach (var filter in model.GetComponentsInChildren<MeshFilter>(true))
                hasMesh |= filter.sharedMesh != null && filter.sharedMesh.vertexCount > 0;
            foreach (var skin in model.GetComponentsInChildren<SkinnedMeshRenderer>(true))
                hasMesh |= skin.sharedMesh != null && skin.sharedMesh.vertexCount > 0;
            if (
                attachment == TripoAttachmentKind.Skinned
                && kind != TripoAssetKind.Character
                && model.GetComponentsInChildren<SkinnedMeshRenderer>(true).Length == 0
            )
                report.Errors.Add(
                    "스킨 부품에는 본과 가중치를 갖춘 SkinnedMeshRenderer가 필요합니다."
                );
            if (!hasMesh)
                report.Errors.Add("표시할 메시가 없습니다.");
            report.ManualChecks.Add("대화 거리와 얼굴 확대에서 틈·관통·외형을 확인하세요.");
            report.ManualChecks.Add("대표 포즈, 표정, 전체 크기 0.85/1/1.15에서 확인하세요.");
            foreach (var skin in model.GetComponentsInChildren<SkinnedMeshRenderer>(true))
            {
                Mesh mesh = skin.sharedMesh;
                if (mesh == null)
                {
                    report.Errors.Add(skin.name + ": 스킨 메시가 없습니다.");
                    continue;
                }
                Transform[] bones = skin.bones;
                foreach (Transform bone in bones)
                    if (bone == null)
                        report.Errors.Add(skin.name + ": 연결되지 않은 본이 있습니다.");
                if (!mesh.isReadable)
                {
                    report.Errors.Add(
                        skin.name + ": 가중치를 검사하려면 Read/Write를 활성화하세요."
                    );
                    continue;
                }
                using var counts = mesh.GetBonesPerVertex();
                using var weights = mesh.GetAllBoneWeights();
                if (counts.Length != mesh.vertexCount || weights.Length == 0)
                    report.Errors.Add(skin.name + ": 정점 가중치가 없습니다.");
                int offset = 0;
                for (int vertex = 0; vertex < counts.Length; vertex++)
                {
                    float sum = 0f;
                    for (int influence = 0; influence < counts[vertex]; influence++)
                        sum += weights[offset++].weight;
                    if (
                        float.IsNaN(sum)
                        || float.IsInfinity(sum)
                        || Mathf.Abs(sum - 1f) > profile.WeightTolerance
                    )
                    {
                        report.Errors.Add(
                            skin.name + ": 정점 " + vertex + "의 가중치 합계가 올바르지 않습니다."
                        );
                        break;
                    }
                }
            }
            return report;
        }
    }
}
