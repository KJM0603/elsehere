using TMPro;
using UnityEngine;

namespace A305.World
{
    /// <summary>
    /// HUD 메뉴(≡) 버튼 옆 아날로그 시계. 매 프레임 게임 시각(<see cref="GameClock.Shared"/>)을 읽어 시침·분침을 돌리고 오전·오후를 적는다.
    /// 게임 시각을 흘리는 일은 장소 씬의 <see cref="GameClockDriver"/>가 하며, 대화 중에는 게임 시각이 멈춰 바늘도 멈춘다.
    /// </summary>
    public class GameClockFaceView : MonoBehaviour
    {
        [SerializeField]
        [Tooltip("시침. 기준점(pivot)이 시계 가운데에 오고 12시를 가리키게 둔다.")]
        private RectTransform hourHand;

        [SerializeField]
        [Tooltip("분침. 기준점(pivot)이 시계 가운데에 오고 12시를 가리키게 둔다.")]
        private RectTransform minuteHand;

        [SerializeField]
        private TMP_Text periodText;

        private readonly GameClockFace face = new GameClockFace();

        /// <summary>게임 시각 gameMinutes(1일차 0시부터 센 분)를 시계에 그린다.</summary>
        public void Draw(double gameMinutes)
        {
            face.Show(gameMinutes);
            // UI 회전은 반시계 방향이 양수라, 시계 방향으로 잰 각도를 뒤집는다.
            hourHand.localEulerAngles = new Vector3(0, 0, -face.HourHandDegrees);
            minuteHand.localEulerAngles = new Vector3(0, 0, -face.MinuteHandDegrees);
            string period = face.IsAfternoon ? "오후" : "오전";
            if (periodText.text != period)
            {
                periodText.text = period;
            }
        }

        private void Update()
        {
            Draw(GameClock.Shared.Minutes);
        }
    }
}
