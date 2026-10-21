using UnityEngine;

namespace A305.Npc
{
    /// <summary>
    /// 애니메이션이 없는 임시 인형을 살짝 흔들어 살아 있어 보이게 한다. 실제 모델이 오면 Animator로 바꾼다.
    /// </summary>
    public class DollIdleSway : MonoBehaviour
    {
        [SerializeField]
        [Min(0f)]
        private float swayDegrees = 4f;

        [SerializeField]
        [Min(0f)]
        private float bobMeters = 0.006f;

        [SerializeField]
        [Min(0.01f)]
        private float cycleSeconds = 2.4f;

        private float phase;
        private Vector3 restPosition;
        private Quaternion restRotation;

        private void Start()
        {
            phase = Random.value * Mathf.PI * 2f;
            restPosition = transform.localPosition;
            restRotation = transform.localRotation;
        }

        private void Update()
        {
            float wave = Mathf.Sin(Time.time * Mathf.PI * 2f / cycleSeconds + phase);
            transform.localRotation = restRotation * Quaternion.Euler(0f, 0f, wave * swayDegrees * 0.5f);
            transform.localPosition = restPosition + Vector3.up * (Mathf.Abs(wave) * bobMeters);
        }
    }
}
