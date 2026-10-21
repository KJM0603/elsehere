using System;

namespace A305.WebBridge
{
    /// <summary>
    /// NPC 대답 SSE(delta·audio·done·error)의 data JSON.
    /// 필드 이름은 AI 워커 계약(docs/api/ai-worker.md 2.3절)의 JSON 이름을 그대로 쓴다.
    /// </summary>
    [Serializable]
    public class NpcReplyEventData
    {
        public string text;
        public int seq;
        public string audio_id;
        public float duration_s;
        public bool tts;
        public string code;
        public string message;
    }
}
