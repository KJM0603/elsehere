using A305.World;
using NUnit.Framework;
using UnityEngine;

namespace A305.World.Tests
{
    public class BoundaryFollowingSignTests
    {
        private static readonly Vector3 Start = new Vector3(21, 10, 0);
        private static readonly Vector3 End = new Vector3(21, 10, 40);

        // 경계선 z 0·10·20은 트여 있고, z 30·40은 경계선에서 14m 앞에 10m 높이 건물이 있다.
        private static readonly float[] Heights = { 0, 0, 0, 10, 10 };
        private static readonly float[] Distances = { 0, 0, 0, 14, 14 };

        [Test]
        public void Follow_WhereNothingBlocks_StaysLowBesideViewerAndFacesThem()
        {
            BoundaryFollowingSign sign = CreateSign();
            try
            {
                var viewer = new Vector3(0, 2.5f, 10);

                sign.Follow(viewer);

                var beside = new Vector3(21, 10, 10);
                Assert.That(Vector3.Distance(sign.transform.position, beside), Is.LessThan(.001f));
                Assert.That(
                    Vector3.Dot(sign.transform.forward, (viewer - beside).normalized),
                    Is.GreaterThan(.999f)
                );
                // 옆으로 기울지 않는다.
                Assert.That(sign.transform.right.y, Is.EqualTo(0).Within(.001f));
            }
            finally
            {
                Object.DestroyImmediate(sign.gameObject);
            }
        }

        [Test]
        public void Follow_BehindBuilding_RisesJustAboveItsRoofline()
        {
            BoundaryFollowingSign sign = CreateSign();
            try
            {
                // 경계선에서 21m, 건물 벽에서 7m 떨어진 거리 한가운데.
                sign.Follow(new Vector3(0, 2.5f, 30));

                // 눈(2.5m)에서 지붕 모서리(10m)를 스치는 시선은 경계선에서 25m 높이에 닿고, 여유 3m를 더한다.
                Assert.That(sign.transform.position.y, Is.EqualTo(28).Within(.01f));
                Assert.That(sign.transform.position.z, Is.EqualTo(30).Within(.001f));
            }
            finally
            {
                Object.DestroyImmediate(sign.gameObject);
            }
        }

        [Test]
        public void Follow_RightUnderBuilding_StopsAtHighestHeight()
        {
            BoundaryFollowingSign sign = CreateSign();
            try
            {
                sign.Follow(new Vector3(6, 2.5f, 30));

                Assert.That(sign.transform.position.y, Is.EqualTo(40).Within(.01f));
            }
            finally
            {
                Object.DestroyImmediate(sign.gameObject);
            }
        }

        [Test]
        public void Follow_BetweenBuildingAndBoundary_StaysLow()
        {
            BoundaryFollowingSign sign = CreateSign();
            try
            {
                sign.Follow(new Vector3(18, 2.5f, 30));

                Assert.That(sign.transform.position.y, Is.EqualTo(10).Within(.01f));
            }
            finally
            {
                Object.DestroyImmediate(sign.gameObject);
            }
        }

        private static BoundaryFollowingSign CreateSign()
        {
            var sign = new GameObject("Sign").AddComponent<BoundaryFollowingSign>();
            sign.Configure(Start, End, 40, 3, Heights, Distances);
            return sign;
        }
    }
}
