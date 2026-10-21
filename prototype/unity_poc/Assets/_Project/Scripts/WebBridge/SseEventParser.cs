using System.Collections.Generic;
using System.Text;

namespace A305.WebBridge
{
    /// <summary>
    /// text/event-stream 글을 조각 단위로 받아 이벤트로 나눈다.
    /// 조각 경계가 줄·이벤트 중간에 와도 다음 조각과 이어 붙여 처리한다.
    /// </summary>
    public class SseEventParser
    {
        private const string DefaultEventName = "message";

        private readonly StringBuilder pendingLine = new StringBuilder();
        private readonly StringBuilder data = new StringBuilder();
        private string eventName = "";
        private bool hasData;
        private bool lastWasCarriageReturn;

        public List<SseEvent> Feed(string chunk)
        {
            var events = new List<SseEvent>();

            foreach (char c in chunk)
            {
                // CRLF는 줄바꿈 하나로 센다. CR이 조각 끝에 오고 LF가 다음 조각에 와도 같다.
                if (c == '\n' && lastWasCarriageReturn)
                {
                    lastWasCarriageReturn = false;
                    continue;
                }

                lastWasCarriageReturn = c == '\r';

                if (c == '\r' || c == '\n')
                {
                    HandleLine(pendingLine.ToString(), events);
                    pendingLine.Clear();
                }
                else
                {
                    pendingLine.Append(c);
                }
            }

            return events;
        }

        private void HandleLine(string line, List<SseEvent> events)
        {
            if (line.Length == 0)
            {
                Dispatch(events);
                return;
            }

            if (line[0] == ':')
            {
                return;
            }

            int colonIndex = line.IndexOf(':');
            string field = colonIndex < 0 ? line : line.Substring(0, colonIndex);
            string value = colonIndex < 0 ? "" : line.Substring(colonIndex + 1);

            if (value.StartsWith(" "))
            {
                value = value.Substring(1);
            }

            if (field == "event")
            {
                eventName = value;
            }
            else if (field == "data")
            {
                if (hasData)
                {
                    data.Append('\n');
                }

                data.Append(value);
                hasData = true;
            }
        }

        private void Dispatch(List<SseEvent> events)
        {
            if (hasData)
            {
                string name = eventName.Length == 0 ? DefaultEventName : eventName;
                events.Add(new SseEvent(name, data.ToString()));
            }

            eventName = "";
            data.Clear();
            hasData = false;
        }
    }
}
