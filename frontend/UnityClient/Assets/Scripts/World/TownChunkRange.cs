using UnityEngine;

namespace A305.World
{
    public static class TownChunkRange
    {
        public static bool ShouldLoad(
            Bounds bounds,
            Vector3 player,
            bool loaded,
            float loadDistance,
            float unloadDistance
        )
        {
            if (loadDistance < 0 || unloadDistance < loadDistance)
                throw new System.ArgumentOutOfRangeException(nameof(unloadDistance));
            player.y = bounds.center.y;
            float distance = Vector3.Distance(player, bounds.ClosestPoint(player));
            return distance <= (loaded ? unloadDistance : loadDistance);
        }
    }
}
