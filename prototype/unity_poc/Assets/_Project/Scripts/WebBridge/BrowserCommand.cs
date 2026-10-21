using System;

namespace A305.WebBridge
{
    /// <summary>
    /// Unity → 브라우저 명령. JsonUtility 직렬화 때문에 공개 필드로 둔다.
    /// cmd: ready, report, stream, record_start, record_stop
    /// </summary>
    [Serializable]
    public class BrowserCommand
    {
        public string cmd;
        public string requestId;
        public string url;
        public string body;
        public bool playAudio;
        public string source;
        public int maxMs;
        public int silenceMs;
        public string name;
        public string text;
    }
}
