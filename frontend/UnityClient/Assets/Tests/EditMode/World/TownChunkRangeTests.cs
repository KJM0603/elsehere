using NUnit.Framework;
using UnityEngine;

namespace A305.World.Tests
{
    public class TownChunkRangeTests
    {
        [Test]
        public void UnloadedChunk_WhenPlayerApproachesItsEdge_LoadsBeforeEntering()
        {
            var bounds = new Bounds(new Vector3(0, 0, 40), new Vector3(20, 20, 20));
            Assert.That(TownChunkRange.ShouldLoad(bounds, Vector3.zero, false, 32, 48), Is.True);
        }

        [TestCase(false, 32, false)]
        [TestCase(true, 32, true)]
        [TestCase(true, 49, false)]
        public void DistanceBetweenLoadAndRelease_DoesNotReloadAtEveryBoundaryStep(
            bool loaded,
            float distance,
            bool expected
        )
        {
            var bounds = new Bounds(Vector3.zero, Vector3.one * 2);
            var player = new Vector3(distance + 1, 200, 0);
            Assert.That(
                TownChunkRange.ShouldLoad(bounds, player, loaded, 24, 48),
                Is.EqualTo(expected)
            );
        }

        [Test]
        public void ReleaseRadiusSmallerThanLoadRadius_RejectsInvalidConfiguration()
        {
            Assert.Throws<System.ArgumentOutOfRangeException>(() =>
                TownChunkRange.ShouldLoad(new Bounds(), Vector3.zero, false, 32, 24)
            );
        }
    }
}
