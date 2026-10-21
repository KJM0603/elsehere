using UnityEngine;
using UnityEngine.InputSystem;

namespace A305.Player
{
    /// <summary>
    /// 3인칭: 대상 뒤 위에서 따라가며 마우스 드래그(또는 Q/E)로 돌린다. 벽에 막히면 벽 앞까지 당겨 온다.
    /// 1인칭 대화: FocusOn으로 눈높이에서 상대 얼굴을 보고, Release로 3인칭으로 돌아간다.
    /// </summary>
    public class FollowCamera : MonoBehaviour
    {
        [SerializeField]
        [Min(0.5f)]
        private float distanceMeters = 4.2f;

        [SerializeField]
        [Range(0f, 80f)]
        private float pitchDegrees = 28f;

        [SerializeField]
        [Min(0f)]
        private float dragDegreesPerPixel = 0.25f;

        [SerializeField]
        [Min(0f)]
        private float keyTurnDegreesPerSecond = 120f;

        [SerializeField]
        [Min(0.01f)]
        private float blendSeconds = 0.45f;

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

        public void FocusOn(Vector3 eyePosition, Vector3 lookAt)
        {
            focused = true;
            focusPosition = eyePosition;
            focusRotation = Quaternion.LookRotation(lookAt - eyePosition, Vector3.up);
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

            if (!focused)
            {
                yawDegrees += ReadTurnInput();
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
            Vector3 pivot = target.position + Vector3.up * 0.8f;
            rotation = Quaternion.Euler(pitchDegrees, yawDegrees, 0f);
            Vector3 back = rotation * Vector3.back;

            // 카메라와 인형 사이에 벽이 있으면 벽 바로 앞까지 당긴다
            float distance = distanceMeters;
            if (Physics.SphereCast(pivot, 0.2f, back, out RaycastHit hit, distanceMeters, ~0, QueryTriggerInteraction.Ignore)
                && hit.transform != target)
            {
                distance = Mathf.Max(0.6f, hit.distance - 0.1f);
            }

            position = pivot + back * distance;
        }

        private float ReadTurnInput()
        {
            float turn = 0f;
            Keyboard keyboard = Keyboard.current;
            if (keyboard != null)
            {
                turn += (keyboard.qKey.isPressed ? -1f : 0f) + (keyboard.eKey.isPressed ? 1f : 0f);
                turn *= keyTurnDegreesPerSecond * Time.deltaTime;
            }

            Mouse mouse = Mouse.current;
            if (mouse != null && (mouse.leftButton.isPressed || mouse.rightButton.isPressed))
            {
                turn += mouse.delta.ReadValue().x * dragDegreesPerPixel;
            }

            return turn;
        }
    }
}
