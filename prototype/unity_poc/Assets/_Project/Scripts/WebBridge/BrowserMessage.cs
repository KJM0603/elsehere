using System;

namespace A305.WebBridge
{
    /// <summary>
    /// 브라우저 → Unity 알림. JsonUtility 직렬화 때문에 공개 필드로 둔다.
    /// PoC type: sse, stream_end, audio_play, audio_end, record_started, record_stopped, stt_result, error
    /// 게임 type: dialogue_closed(npcId), npc_speaking(npcId, active), pointer_lock(active), pointer_inside(active), debug_talk(npcId, 자동 확인용)
    /// </summary>
    [Serializable]
    public class BrowserMessage
    {
        public string type;
        public string npcId;
        public bool active;
        public string requestId;
        public string sseEvent;
        public string data;
        public int seq;
        public double waitMs;
        public string reason;
        public double ms;
        public int bytes;
        public int sampleRate;
        public double audioMs;
        public double uploadMs;
        public string text;
        public string code;
        public string message;
    }
}
