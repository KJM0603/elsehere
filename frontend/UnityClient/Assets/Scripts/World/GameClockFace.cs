namespace A305.World
{
    /// <summary>
    /// 아날로그 시계에 보일 게임 시각과 바늘 각도. 각도는 12시에서 시계 방향으로 잰다. 실제 10분이 게임 하루라
    /// 시침은 실제 5분에 한 바퀴 돈다(<see cref="GameClock.GameMinutesPerRealSecond"/>).
    /// </summary>
    public sealed class GameClockFace
    {
        /// <summary>
        /// 서버 시각으로 맞출 때 이만큼(게임 분)까지 뒤로 가는 값은 바늘을 되돌리지 않고 게임 시각이 따라잡을 때까지 기다린다.
        /// 서버는 하루 중 분을 정수로 주고 신호 사이 시간을 서버 시계로 세서, 맞출 때마다 1분 안팎으로 뒤로 갈 수 있다.
        /// 게임 5분은 실제 2초다.
        /// </summary>
        public const double HoldBackMinutes = 5;

        private const double MinutesPerHalfDay = 12 * 60;
        private const double MinutesPerHour = 60;

        private bool shown;

        /// <summary>1일차 0시부터 센, 시계가 지금 가리키는 게임 시각(분).</summary>
        public double ShownMinutes { get; private set; }

        public float HourHandDegrees => Degrees(ShownMinutes, MinutesPerHalfDay);

        public float MinuteHandDegrees => Degrees(ShownMinutes, MinutesPerHour);

        public bool IsAfternoon => ShownMinutes % (2 * MinutesPerHalfDay) >= MinutesPerHalfDay;

        /// <summary>게임 시각을 보인다. 조금 뒤로 간 값이면 따라잡을 때까지 지금 바늘을 그대로 둔다.</summary>
        public void Show(double gameMinutes)
        {
            bool slightlyBehind =
                gameMinutes < ShownMinutes && ShownMinutes - gameMinutes <= HoldBackMinutes;
            if (shown && slightlyBehind)
            {
                return;
            }

            ShownMinutes = gameMinutes;
            shown = true;
        }

        private static float Degrees(double minutes, double minutesPerTurn)
        {
            return (float)(minutes % minutesPerTurn / minutesPerTurn * 360);
        }
    }
}
