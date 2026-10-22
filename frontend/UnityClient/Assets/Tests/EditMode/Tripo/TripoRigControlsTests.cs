using A305.EditorTools.Tripo;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.Animations.Rigging;

namespace A305.Tripo.Tests
{
    public class TripoRigControlsTests
    {
        [Test]
        public void AddLimb_CreatesReadyHandlesWithoutMovingBones_AndPreservesEditedTarget()
        {
            var owner = new GameObject("Character");
            var upper = new GameObject("Upper");
            upper.transform.SetParent(owner.transform, false);
            var lower = new GameObject("Lower");
            lower.transform.SetParent(upper.transform, false);
            lower.transform.localPosition = Vector3.right;
            var hand = new GameObject("Hand");
            hand.transform.SetParent(lower.transform, false);
            hand.transform.localPosition = Vector3.right;
            var rig = new GameObject("Controls");
            rig.transform.SetParent(owner.transform, false);
            try
            {
                Vector3 rest = hand.transform.position;
                var control = TripoRigControls.AddLimb(
                    rig,
                    "LeftHand",
                    upper.transform,
                    lower.transform,
                    hand.transform
                );
                Assert.That(control, Is.Not.Null);
                var constraint = control.GetComponent<TwoBoneIKConstraint>();
                Assert.That(constraint.data.root, Is.SameAs(upper.transform));
                Assert.That(constraint.data.tip, Is.SameAs(hand.transform));
                Assert.That(constraint.data.target.position, Is.EqualTo(rest));
                Assert.That(hand.transform.position, Is.EqualTo(rest));
                constraint.data.target.position += Vector3.up;
                var repeated = TripoRigControls.AddLimb(
                    rig,
                    "LeftHand",
                    upper.transform,
                    lower.transform,
                    hand.transform
                );
                Assert.That(repeated, Is.SameAs(control));
                Assert.That(constraint.data.target.position, Is.EqualTo(rest + Vector3.up));
            }
            finally
            {
                Object.DestroyImmediate(owner);
            }
        }
    }
}
