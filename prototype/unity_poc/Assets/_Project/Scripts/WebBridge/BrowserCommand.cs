using System;

namespace A305.WebBridge
{
    /// <summary>
    /// Unity → 브라우저 명령. JsonUtility 직렬화 때문에 공개 필드로 둔다.
    /// PoC cmd: ready, report, stream, record_start, record_stop
    /// 게임 cmd: talk_hint(npcId, 비면 숨김), npc_called(npcId), dialogue_open(npcId, text=시작 계기), dialogue_close,
    /// look_mode(text=free·locked·off), aim(npcId, text=near·far, 비면 조준 없음)
    /// </summary>
    [Serializable]
    public class BrowserCommand
    {
        public string cmd;
        public string npcId;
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
