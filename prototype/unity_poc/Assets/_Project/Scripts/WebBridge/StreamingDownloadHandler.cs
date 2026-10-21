using System;
using System.Text;
using UnityEngine.Networking;

namespace A305.WebBridge
{
    /// <summary>
    /// UnityWebRequest로 SSE를 받으면서 조각이 올 때마다 이벤트를 넘긴다.
    /// WebGL에서 조각이 실제로 나눠 오는지는 ChunkCount로 확인한다.
    /// </summary>
    public class StreamingDownloadHandler : DownloadHandlerScript
    {
        private const int BufferSizeBytes = 4096;

        private readonly Decoder decoder = new UTF8Encoding(false).GetDecoder();
        private readonly SseEventParser parser = new SseEventParser();
        private readonly Action<SseEvent> onEvent;

        public StreamingDownloadHandler(Action<SseEvent> onEvent)
            : base(new byte[BufferSizeBytes])
        {
            this.onEvent = onEvent;
        }

        public int ChunkCount { get; private set; }

        protected override bool ReceiveData(byte[] buffer, int dataLength)
        {
            if (buffer == null || dataLength <= 0)
            {
                return true;
            }

            ChunkCount++;

            // 한글 같은 여러 바이트 글자가 조각 경계에서 잘려도 decoder가 다음 조각과 이어 준다.
            var chars = new char[decoder.GetCharCount(buffer, 0, dataLength)];
            decoder.GetChars(buffer, 0, dataLength, chars, 0);

            foreach (SseEvent sseEvent in parser.Feed(new string(chars)))
            {
                onEvent(sseEvent);
            }

            return true;
        }
    }
}
