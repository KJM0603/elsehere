using UnityEngine;

namespace A305.Npc
{
    /// <summary>
    /// 말을 걸 수 있는 NPC. npcId는 서버 NPC 정의(/game/npcs)의 키와 같아야 한다.
    /// 말하는 동안에는 위아래로 살짝 들썩여 누가 말하는지 보이게 한다(립싱크 대신).
    /// </summary>
    public class NpcTalkTarget : MonoBehaviour
    {
        [SerializeField]
        private string npcId = "";

        [SerializeField]
        [Tooltip("행인처럼 플레이어가 가까이 오면 먼저 말을 거는가")]
        private bool callsOutFirst;

        [SerializeField]
        [Min(0f)]
        private float speakingBobMeters = 0.025f;

        private Vector3 restScale;
        private bool speaking;

        public string NpcId => npcId;
        public bool CallsOutFirst => callsOutFirst;
        public bool HasCalledOut { get; set; }
        public Vector3 HeadPosition => transform.position + Vector3.up * PlaceholderDollBuilder.HeadCenterMeters;

        public void Configure(string id, bool callsOut)
        {
            npcId = id;
            callsOutFirst = callsOut;
        }

        public void SetSpeaking(bool isSpeaking)
        {
            speaking = isSpeaking;
            if (!speaking)
            {
                transform.localScale = restScale;
            }
        }

        public void FaceTowards(Vector3 point)
        {
            Vector3 direction = Vector3.ProjectOnPlane(point - transform.position, Vector3.up);
            if (direction.sqrMagnitude > 0.001f)
            {
                // 인형 몸은 자식으로 180도 돌려 붙여, 이 오브젝트의 +Z가 얼굴 방향이다
                transform.rotation = Quaternion.LookRotation(direction, Vector3.up);
            }
        }

        private void Start()
        {
            restScale = transform.localScale;
        }

        private void Update()
        {
            if (speaking)
            {
                float bob = Mathf.Abs(Mathf.Sin(Time.time * 14f)) * speakingBobMeters;
                transform.localScale = new Vector3(restScale.x, restScale.y * (1f + bob), restScale.z);
            }
        }
    }
}
