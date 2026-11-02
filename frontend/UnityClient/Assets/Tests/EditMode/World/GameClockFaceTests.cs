using NUnit.Framework;

namespace A305.World.Tests
{
    public class GameClockFaceTests
    {
        [Test]
        public void Show_EightInTheMorning_PointsHourHandAtEightAndMinuteHandAtTwelve()
        {
            var face = new GameClockFace();

            face.Show(8 * 60);

            Assert.That(face.HourHandDegrees, Is.EqualTo(240).Within(0.001));
            Assert.That(face.MinuteHandDegrees, Is.EqualTo(0).Within(0.001));
            Assert.That(face.IsAfternoon, Is.False);
        }

        [Test]
        public void Show_HalfPastThreeInTheAfternoon_PointsHandsBetweenThreeAndFourAndAtSix()
        {
            var face = new GameClockFace();

            face.Show(15 * 60 + 30);

            Assert.That(face.HourHandDegrees, Is.EqualTo(105).Within(0.001));
            Assert.That(face.MinuteHandDegrees, Is.EqualTo(180).Within(0.001));
            Assert.That(face.IsAfternoon, Is.True);
        }

        [Test]
        public void Show_AroundNoonAndMidnight_SwitchesMorningAndAfternoon()
        {
            var face = new GameClockFace();

            face.Show(12 * 60 - 0.5);
            bool beforeNoon = face.IsAfternoon;
            face.Show(12 * 60);
            bool atNoon = face.IsAfternoon;
            float noonHour = face.HourHandDegrees;
            face.Show(24 * 60);
            bool nextMidnight = face.IsAfternoon;
            float midnightHour = face.HourHandDegrees;

            Assert.That(beforeNoon, Is.False);
            Assert.That(atNoon, Is.True);
            Assert.That(noonHour, Is.EqualTo(0).Within(0.001));
            Assert.That(nextMidnight, Is.False);
            Assert.That(midnightHour, Is.EqualTo(0).Within(0.001));
        }

        [Test]
        public void Show_FiveRealMinutesLater_HourHandMakesOneFullTurn()
        {
            var face = new GameClockFace();
            double start = 8 * 60;
            face.Show(start);
            float startHour = face.HourHandDegrees;

            face.Show(start + 150 * GameClock.GameMinutesPerRealSecond);
            float halfTurn = face.HourHandDegrees;
            face.Show(start + 300 * GameClock.GameMinutesPerRealSecond);
            float fullTurn = face.HourHandDegrees;

            Assert.That(halfTurn, Is.EqualTo(startHour + 180 - 360).Within(0.001));
            Assert.That(fullTurn, Is.EqualTo(startHour).Within(0.001));
            Assert.That(face.IsAfternoon, Is.True);
        }

        [Test]
        public void Show_ServerSetsTimeSlightlyBack_HoldsHandsUntilTimeCatchesUp()
        {
            var face = new GameClockFace();
            face.Show(600);

            face.Show(599.2);
            double held = face.ShownMinutes;
            face.Show(599.9);
            double stillHeld = face.ShownMinutes;
            face.Show(600.3);

            Assert.That(held, Is.EqualTo(600));
            Assert.That(stillHeld, Is.EqualTo(600));
            Assert.That(face.ShownMinutes, Is.EqualTo(600.3));
        }

        [Test]
        public void Show_ServerSetsTimeFarBack_MovesHandsBackRightAway()
        {
            var face = new GameClockFace();
            face.Show(600);

            face.Show(600 - GameClockFace.HoldBackMinutes - 1);

            Assert.That(face.ShownMinutes, Is.EqualTo(600 - GameClockFace.HoldBackMinutes - 1));
        }

        [Test]
        public void Show_ServerSetsTimeFarAhead_MovesHandsForwardRightAway()
        {
            var face = new GameClockFace();
            face.Show(8 * 60);

            face.Show(2 * 24 * 60 + 14 * 60);

            Assert.That(face.ShownMinutes, Is.EqualTo(2 * 24 * 60 + 14 * 60));
            Assert.That(face.HourHandDegrees, Is.EqualTo(60).Within(0.001));
            Assert.That(face.IsAfternoon, Is.True);
        }
    }
}
