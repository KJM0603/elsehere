using A305.Theme;
using NUnit.Framework;
using TMPro;
using UnityEditor;
using UnityEngine;

namespace A305.World.Tests
{
    /// <summary>HUD 프리팹의 아날로그 시계가 메뉴(≡) 버튼 옆에 있고 게임 시각대로 바늘을 돌리는지 확인한다.</summary>
    public class GameClockFaceViewTests
    {
        private const string HudPath = "Assets/Prefabs/Learning/LearningHud.prefab";

        private GameObject hud;

        [SetUp]
        public void CreateHud()
        {
            hud = (GameObject)
                PrefabUtility.InstantiatePrefab(AssetDatabase.LoadAssetAtPath<GameObject>(HudPath));
        }

        [TearDown]
        public void DestroyHud()
        {
            Object.DestroyImmediate(hud);
        }

        [Test]
        public void LearningHud_ClockSitsLeftOfTheMenuButtonAtTheSameSize()
        {
            Transform bar = hud.transform.Find("Panel/MenuBar");
            var clock = bar.GetComponentInChildren<GameClockFaceView>(true);
            Transform menuButton = bar.Find("MenuButton");

            Assert.That(clock, Is.Not.Null, "메뉴 줄에 시계가 있어야 합니다.");
            Assert.That(clock.transform.parent, Is.EqualTo(bar));
            Assert.That(clock.gameObject.activeSelf, Is.True);
            Assert.That(
                clock.transform.GetSiblingIndex(),
                Is.LessThan(menuButton.GetSiblingIndex()),
                "시계는 메뉴 버튼 왼쪽에 있어야 합니다."
            );
            var clockSize = clock.GetComponent<UnityEngine.UI.LayoutElement>();
            var buttonSize = menuButton.GetComponent<UnityEngine.UI.LayoutElement>();
            Assert.That(clockSize.preferredWidth, Is.EqualTo(buttonSize.preferredWidth));
            Assert.That(clockSize.preferredHeight, Is.EqualTo(buttonSize.preferredHeight));
            Assert.That(clock.GetComponent<ThemedElement>(), Is.Not.Null);
        }

        [Test]
        public void Draw_HalfPastThreeInTheAfternoon_TurnsHandsWithoutAnyText()
        {
            var clock = hud.GetComponentInChildren<GameClockFaceView>(true);
            Transform dial = clock.transform.Find("Face/Dial");

            clock.Draw(15 * 60 + 30);

            Assert.That(
                Mathf.DeltaAngle(dial.Find("HourHand").localEulerAngles.z, -105),
                Is.EqualTo(0).Within(0.01)
            );
            Assert.That(
                Mathf.DeltaAngle(dial.Find("MinuteHand").localEulerAngles.z, 180),
                Is.EqualTo(0).Within(0.01)
            );
            Assert.That(
                clock.GetComponentsInChildren<TMP_Text>(true),
                Is.Empty,
                "시계에는 오전·오후 같은 글자 없이 눈금과 바늘만 둡니다."
            );
        }
    }
}
