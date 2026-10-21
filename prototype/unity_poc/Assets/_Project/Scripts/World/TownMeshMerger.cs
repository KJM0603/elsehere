using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace A305.World
{
    /// <summary>
    /// 움직이지 않는 마을 조각(수천 개)을 재질별로 큰 메시 몇 개로 합친다.
    /// WebGL은 그리기 호출과 물체마다의 컬링이 무거워, 조각이 많으면 내장 그래픽 노트북에서 렉이 난다(S15P31A305-213).
    /// 충돌체는 원래 물체에 그대로 남기고 그림(MeshRenderer)만 지운다. 글자(TextMesh)는 합치지 않는다.
    /// </summary>
    public static class TownMeshMerger
    {
        private const float CellMeters = 16f;

        /// <summary>
        /// 숨겼다 보였다 하는 묶음은 묶음 안에서만 재질별로 합쳐 새 그림 목록을 돌려준다(글자는 그대로 포함).
        /// 합친 메시는 parent 아래에 두므로 parent를 끄면 함께 꺼진다.
        /// </summary>
        public static Renderer[] MergeGroup(Transform parent, Renderer[] parts)
        {
            var result = new List<Renderer>();
            var meshParts = new List<MeshRenderer>();
            foreach (Renderer part in parts)
            {
                if (part is MeshRenderer meshPart && IsMergeable(meshPart))
                {
                    meshParts.Add(meshPart);
                }
                else
                {
                    result.Add(part);
                }
            }

            result.AddRange(Combine(parent, meshParts, part => (part.sharedMaterial, 0, 0)));
            return result.ToArray();
        }

        /// <summary>나머지 조각을 재질·16m 구역별로 합친다. 구역으로 나눠야 화면 밖 메시를 건너뛸 수 있다.</summary>
        /// <returns>(합친 조각 수, 만든 메시 수)</returns>
        public static (int parts, int meshes) MergeRest(Transform root, HashSet<Renderer> keepSeparate)
        {
            List<MeshRenderer> parts = root.GetComponentsInChildren<MeshRenderer>()
                .Where(part => !keepSeparate.Contains(part) && IsMergeable(part))
                .ToList();
            var merged = new GameObject("Merged").transform;
            merged.SetParent(root, false);
            int meshes = Combine(merged, parts, part =>
            {
                Vector3 center = part.bounds.center;
                return (part.sharedMaterial, Mathf.FloorToInt(center.x / CellMeters), Mathf.FloorToInt(center.z / CellMeters));
            }).Count;
            return (parts.Count, meshes);
        }

        private static bool IsMergeable(MeshRenderer part)
        {
            var filter = part.GetComponent<MeshFilter>();
            return part.enabled && filter != null && filter.sharedMesh != null && filter.sharedMesh.isReadable;
        }

        private static List<Renderer> Combine(Transform parent, List<MeshRenderer> parts, System.Func<MeshRenderer, (Material, int, int)> keyOf)
        {
            Matrix4x4 toParent = parent.worldToLocalMatrix;
            var created = new List<Renderer>();
            foreach (IGrouping<(Material, int, int), MeshRenderer> bucket in parts.GroupBy(keyOf))
            {
                CombineInstance[] instances = bucket
                    .Select(part => new CombineInstance { mesh = part.GetComponent<MeshFilter>().sharedMesh, transform = toParent * part.localToWorldMatrix })
                    .ToArray();
                var mesh = new Mesh { name = "Merged", indexFormat = UnityEngine.Rendering.IndexFormat.UInt32 };
                mesh.CombineMeshes(instances, true, true);
                var chunk = new GameObject("Merged", typeof(MeshFilter), typeof(MeshRenderer));
                chunk.transform.SetParent(parent, false);
                chunk.GetComponent<MeshFilter>().sharedMesh = mesh;
                var meshRenderer = chunk.GetComponent<MeshRenderer>();
                meshRenderer.sharedMaterial = bucket.Key.Item1;
                created.Add(meshRenderer);
                foreach (MeshRenderer part in bucket)
                {
                    // Destroy는 프레임 끝에 일어나므로 먼저 꺼서 다음 합치기에서 다시 잡히지 않게 한다
                    part.enabled = false;
                    Object.Destroy(part);
                }
            }

            return created;
        }
    }
}
