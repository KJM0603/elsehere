using UnityEngine;

namespace A305.World
{
    [CreateAssetMenu(menuName = "A305/World/Town Streaming Settings")]
    public sealed class TownStreamingSettings : ScriptableObject
    {
        [SerializeField, Min(8)]
        private float cellSizeMeters = 24;

        [SerializeField, Min(0)]
        private float loadDistanceMeters = 28;

        [SerializeField, Min(0)]
        private float unloadDistanceMeters = 44;

        [SerializeField, Min(0.1f)]
        private float refreshIntervalSeconds = 0.5f;

        [SerializeField]
        private string revision;

        [SerializeField]
        private bool sharedBundle;
        public float CellSizeMeters => cellSizeMeters;
        public float LoadDistanceMeters => loadDistanceMeters;
        public float UnloadDistanceMeters => unloadDistanceMeters;
        public float RefreshIntervalSeconds => refreshIntervalSeconds;
        public string Revision => revision;
        public bool SharedBundle => sharedBundle;

        public void ConfigureBuild(string revision, bool sharedBundle)
        {
            this.revision = revision;
            this.sharedBundle = sharedBundle;
        }
    }
}
