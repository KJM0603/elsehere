using UnityEngine;

namespace A305.World
{
    public sealed class TownChunkData : ScriptableObject
    {
        [System.Serializable]
        public struct Surface
        {
            public Mesh mesh;
            public Material[] materials;
        }

        [SerializeField]
        private Surface[] surfaces;

        [SerializeField]
        private Mesh[] collisionMeshes;
        public Surface[] Surfaces => surfaces;
        public Mesh[] CollisionMeshes => collisionMeshes;

        public void Configure(Surface[] surfaces, Mesh[] collisionMeshes)
        {
            this.surfaces = surfaces;
            this.collisionMeshes = collisionMeshes;
        }
    }
}
