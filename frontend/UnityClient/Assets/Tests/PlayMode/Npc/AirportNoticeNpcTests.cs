using System.Collections;
using System.Reflection;
using A305.World;
using NUnit.Framework;
using TMPro;
using UnityEngine;
using UnityEngine.TestTools;

namespace A305.Npc.PlayModeTests
{
    public class AirportNoticeNpcTests
    {
        [UnityTest]
        public IEnumerator RepeatedInteraction_ShowsFixedNoticeWithoutDialogueServices()
        {
            var root = new GameObject("NoticeTest");
            root.SetActive(false);
            var plate = new GameObject("Plate");
            plate.transform.SetParent(root.transform);
            var label = plate.AddComponent<TextMeshProUGUI>();
            var view = root.AddComponent<HudNoticeView>();
            Set(view, "plate", plate);
            Set(view, "label", label);
            var npc = root.AddComponent<AirportNoticeNpc>();
            Set(npc, "notice", view);
            root.SetActive(true);
            try
            {
                npc.ShowNotice();
                Assert.That(view.IsShowing, Is.True);
                Assert.That(view.Message, Is.EqualTo(AirportNoticeNpc.Message));
                view.Hide();
                npc.ShowNotice();
                Assert.That(view.Message, Is.EqualTo(AirportNoticeNpc.Message));
                yield return null;
            }
            finally
            {
                Object.DestroyImmediate(root);
            }
        }

        private static void Set(object target, string field, object value) =>
            target
                .GetType()
                .GetField(field, BindingFlags.Instance | BindingFlags.NonPublic)
                .SetValue(target, value);
    }
}
