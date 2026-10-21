using UnityEngine;

namespace A305.Player
{
    /// <summary>
    /// 3인칭: 대상 뒤 위에서 따라간다. 돌리기·올려다보기·확대는 MouseLook이 Look·Zoom으로 넘긴다.
    /// 벽에 막히면 벽 앞까지 당긴다. 웹 프로토타입(mvp_web updateCamera)과 같은 동작이다.
    /// 올려다보기(pitch &lt; 0): 카메라는 허리 높이에서 멈추고 시선만 더 든다(천장·하늘만 보이지 않게, 2026-10-19 조정값).
    /// 1인칭 대화: FocusOn으로 눈높이 반 걸음 뒤에서 상대 얼굴을 보며, 오른쪽 대화창에 가리지 않게 얼굴을 왼쪽에 둔다.
    /// </summary>
    public class FollowCamera : MonoBehaviour
    {
        [SerializeField]
        [Min(0.5f)]
        private float distanceMeters = 4f;

        [SerializeField]
        [Min(0.5f)]
        private float minDistanceMeters = 2f;

        [SerializeField]
        [Min(0.5f)]
        private float maxDistanceMeters = 7f;

        [SerializeField]
        [Range(-90f, 90f)]
        private float pitchDegrees = 20f;

        [SerializeField]
        [Range(-90f, 0f)]
        [Tooltip("올려다볼 수 있는 한계 (웹 프로토타입 -0.6 rad)")]
        private float minPitchDegrees = -34f;

        [SerializeField]
        [Range(0f, 90f)]
        [Tooltip("내려다볼 수 있는 한계 (웹 프로토타입 1.05 rad)")]
        private float maxPitchDegrees = 60f;

        [SerializeField]
        [Min(0f)]
        [Tooltip("올려다볼 때 카메라가 멈추는 높이 (인형 허리)")]
        private float lookUpFloorMeters = 0.42f;

        [SerializeField]
        [Min(0.01f)]
        private float blendSeconds = 0.45f;

        [SerializeField]
        [Range(0f, 0.5f)]
        [Tooltip("대화할 때 얼굴을 화면 왼쪽으로 옮기는 정도 (오른쪽 대화창)")]
        private float dialogueShiftRatio = 0.18f;

        private Transform target;
        private float yawDegrees;
        private bool focused;
        private Vector3 focusPosition;
        private Quaternion focusRotation;
        private float blend;

        public void Initialize(Transform followTarget, float startYawDegrees)
        {
            target = followTarget;
            yawDegrees = startYawDegrees;
        }

        public void Look(float yawDeltaDegrees, float pitchDeltaDegrees)
        {
            if (focused)
            {
                return;
            }

            yawDegrees += yawDeltaDegrees;
            pitchDegrees = Mathf.Clamp(pitchDegrees + pitchDeltaDegrees, minPitchDegrees, maxPitchDegrees);
        }

        public void Zoom(float deltaMeters)
        {
            if (!focused)
            {
                distanceMeters = Mathf.Clamp(distanceMeters + deltaMeters, minDistanceMeters, maxDistanceMeters);
            }
        }

        public void FocusOn(Vector3 eyePosition, Vector3 headPosition)
        {
            focused = true;
            Vector3 toward = Vector3.ProjectOnPlane(headPosition - eyePosition, Vector3.up);
            float distance = toward.magnitude;
            toward.Normalize();

            // 눈에서 반 걸음 뒤: 상대 상반신과 주변이 보이게 (웹 프로토타입과 같음)
            focusPosition = eyePosition - toward * 0.2f;
            Vector3 right = Vector3.Cross(Vector3.up, toward);
            Vector3 lookAt = headPosition + right * (dialogueShiftRatio * distance) - Vector3.up * (0.1f * distance);
            focusRotation = Quaternion.LookRotation(lookAt - focusPosition, Vector3.up);
        }

        public void Release()
        {
            focused = false;
            // 대화 상대를 등지지 않게, 지금 보던 방향을 3인칭 방향으로 이어 받는다
            yawDegrees = transform.eulerAngles.y;
        }

        private void LateUpdate()
        {
            if (target == null)
            {
                return;
            }

            blend = Mathf.MoveTowards(blend, focused ? 1f : 0f, Time.deltaTime / blendSeconds);
            ThirdPersonPose(out Vector3 followPosition, out Quaternion followRotation);
            float t = Mathf.SmoothStep(0f, 1f, blend);
            transform.SetPositionAndRotation(
                Vector3.Lerp(followPosition, focusPosition, t),
                Quaternion.Slerp(followRotation, focusRotation, t)
            );
        }

        private void ThirdPersonPose(out Vector3 position, out Quaternion rotation)
        {
            Vector3 pivot = target.position + Vector3.up * 1f;
            rotation = Quaternion.Euler(pitchDegrees, yawDegrees, 0f);
            Vector3 back = rotation * Vector3.back;

            // 카메라와 인형 사이에 벽이 있으면 벽 바로 앞까지 당긴다 (플레이어는 Ignore Raycast 층이라 맞지 않음)
            float distance = distanceMeters;
            if (Physics.SphereCast(pivot, 0.15f, back, out RaycastHit hit, distanceMeters, Physics.DefaultRaycastLayers, QueryTriggerInteraction.Ignore))
            {
                distance = Mathf.Max(0.4f, hit.distance - 0.1f);
            }

            position = pivot + back * distance;

            float floor = target.position.y + lookUpFloorMeters;
            if (pitchDegrees < 0f && position.y < floor)
            {
                position.y = floor;
                Vector3 flat = Vector3.ProjectOnPlane(pivot - position, Vector3.up);
                float elevation = Mathf.Max(Mathf.Atan2(pivot.y - position.y, flat.magnitude), -pitchDegrees * 0.7f * Mathf.Deg2Rad);
                Vector3 forward = Quaternion.Euler(0f, yawDegrees, 0f) * Vector3.forward;
                rotation = Quaternion.LookRotation(forward + Vector3.up * Mathf.Tan(elevation), Vector3.up);
            }
        }
    }
}
