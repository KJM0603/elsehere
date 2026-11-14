using UnityEngine;

namespace A305.World
{
    public sealed class TownChunkBinding : MonoBehaviour
    {
        [SerializeField]
        private string bundleName;

        [SerializeField]
        private Bounds bounds;

        [SerializeField]
        private MeshFilter[] filters;

        [SerializeField]
        private MeshRenderer[] renderers;

        [SerializeField]
        private MeshCollider[] colliders;

        [SerializeField]
        private GameObject distantShape;
        public string BundleName => bundleName;
        public Bounds Bounds => bounds;

        public void Configure(
            string bundleName,
            Bounds bounds,
            MeshFilter[] filters,
            MeshRenderer[] renderers,
            MeshCollider[] colliders,
            GameObject distantShape
        )
        {
            this.bundleName = bundleName;
            this.bounds = bounds;
            this.filters = filters;
            this.renderers = renderers;
            this.colliders = colliders;
            this.distantShape = distantShape;
        }

        public void Apply(TownChunkData data)
        {
            if (
                data.Surfaces.Length != filters.Length
                || data.CollisionMeshes.Length != colliders.Length
            )
                throw new System.InvalidOperationException(
                    "마을 청크 데이터와 씬의 연결 개수가 다릅니다."
                );
            for (int index = 0; index < filters.Length; index++)
            {
                filters[index].sharedMesh = data.Surfaces[index].mesh;
                renderers[index].sharedMaterials = data.Surfaces[index].materials;
            }
            for (int index = 0; index < colliders.Length; index++)
                colliders[index].sharedMesh = data.CollisionMeshes[index];
            if (distantShape != null)
                distantShape.SetActive(false);
        }

        public void Release()
        {
            foreach (MeshFilter filter in filters)
                if (filter != null)
                    filter.sharedMesh = null;
            foreach (MeshRenderer renderer in renderers)
                if (renderer != null)
                    renderer.sharedMaterials = System.Array.Empty<Material>();
            foreach (MeshCollider collider in colliders)
                if (collider != null)
                    collider.sharedMesh = null;
            if (distantShape != null)
                distantShape.SetActive(true);
        }
    }
}
