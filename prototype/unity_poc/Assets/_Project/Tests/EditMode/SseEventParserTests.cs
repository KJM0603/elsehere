using System.Collections.Generic;
using A305.WebBridge;
using NUnit.Framework;

namespace A305.Tests.EditMode
{
    public class SseEventParserTests
    {
        [Test]
        public void Feed_WholeEvent_ReturnsNameAndData()
        {
            var parser = new SseEventParser();

            List<SseEvent> events = parser.Feed("event: delta\ndata: {\"text\": \"Hi\"}\n\n");

            Assert.AreEqual(1, events.Count);
            Assert.AreEqual("delta", events[0].Name);
            Assert.AreEqual("{\"text\": \"Hi\"}", events[0].Data);
        }

        [Test]
        public void Feed_EventSplitAcrossChunks_WaitsForBlankLine()
        {
            var parser = new SseEventParser();

            List<SseEvent> first = parser.Feed("event: del");
            List<SseEvent> second = parser.Feed("ta\ndata: {\"te");
            List<SseEvent> third = parser.Feed("xt\": \"Hi\"}\n");
            List<SseEvent> fourth = parser.Feed("\n");

            Assert.IsEmpty(first);
            Assert.IsEmpty(second);
            Assert.IsEmpty(third);
            Assert.AreEqual(1, fourth.Count);
            Assert.AreEqual("delta", fourth[0].Name);
            Assert.AreEqual("{\"text\": \"Hi\"}", fourth[0].Data);
        }

        [Test]
        public void Feed_CrLfSplitBetweenChunks_CountsAsOneLineBreak()
        {
            var parser = new SseEventParser();

            List<SseEvent> first = parser.Feed("event: done\r");
            List<SseEvent> second = parser.Feed("\ndata: {}\r");
            List<SseEvent> events = parser.Feed("\n\r\n");

            Assert.IsEmpty(first);
            Assert.IsEmpty(second);
            Assert.AreEqual(1, events.Count);
            Assert.AreEqual("done", events[0].Name);
            Assert.AreEqual("{}", events[0].Data);
        }

        [Test]
        public void Feed_SeveralDataLines_JoinsWithLineBreak()
        {
            var parser = new SseEventParser();

            List<SseEvent> events = parser.Feed("data: first\ndata: second\n\n");

            Assert.AreEqual(1, events.Count);
            Assert.AreEqual("first\nsecond", events[0].Data);
        }

        [Test]
        public void Feed_NoEventField_UsesMessageName()
        {
            var parser = new SseEventParser();

            List<SseEvent> events = parser.Feed("data: x\n\n");

            Assert.AreEqual("message", events[0].Name);
        }

        [Test]
        public void Feed_CommentAndEmptyBlock_ReturnsNothing()
        {
            var parser = new SseEventParser();

            List<SseEvent> events = parser.Feed(": keep-alive\n\nevent: delta\n\n");

            Assert.IsEmpty(events);
        }

        [Test]
        public void Feed_TwoEventsInOneChunk_ReturnsBothInOrder()
        {
            var parser = new SseEventParser();

            List<SseEvent> events = parser.Feed("event: delta\ndata: a\n\nevent: audio\ndata: b\n\n");

            Assert.AreEqual(2, events.Count);
            Assert.AreEqual("delta", events[0].Name);
            Assert.AreEqual("audio", events[1].Name);
        }

        [Test]
        public void Feed_EventNameDoesNotLeakIntoNextEvent()
        {
            var parser = new SseEventParser();

            List<SseEvent> events = parser.Feed("event: audio\ndata: a\n\ndata: b\n\n");

            Assert.AreEqual("message", events[1].Name);
        }
    }
}
