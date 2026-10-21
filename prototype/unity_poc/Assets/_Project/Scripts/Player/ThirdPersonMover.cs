using UnityEngine;
using UnityEngine.InputSystem;

namespace A305.Player
{
    /// <summary>
    /// WASD(방향키)로 카메라 기준 이동, Shift로 달리기. 대화 중에는 MovementLocked로 멈춘다.
    /// </summary>
    [RequireComponent(typeof(CharacterController))]
    public class ThirdPersonMover : MonoBehaviour
    {
        [SerializeField]
        [Min(0f)]
        private float walkSpeedMetersPerSecond = 2.4f;

        [SerializeField]
        [Min(0f)]
        private float runSpeedMetersPerSecond = 4.2f;

        [SerializeField]
        [Min(0f)]
        private float turnDegreesPerSecond = 720f;

        [SerializeField]
        [Min(0f)]
        private float gravityMetersPerSecondSquared = 18f;

        private CharacterController controller;
        private Transform cameraTransform;
        private float verticalSpeed;

        public bool MovementLocked { get; set; }

        public void Initialize(Transform followCamera)
        {
            cameraTransform = followCamera;
        }

        private void Awake()
        {
            controller = GetComponent<CharacterController>();
        }

        private void Update()
        {
            Vector2 input = MovementLocked ? Vector2.zero : ReadMoveInput();
            Vector3 move = Vector3.zero;

            if (input.sqrMagnitude > 0.01f && cameraTransform != null)
            {
                Vector3 forward = Vector3.ProjectOnPlane(cameraTransform.forward, Vector3.up).normalized;
                Vector3 right = Vector3.Cross(Vector3.up, forward);
                Vector3 direction = (forward * input.y + right * input.x).normalized;
                bool running = Keyboard.current != null && Keyboard.current.shiftKey.isPressed;
                move = direction * (running ? runSpeedMetersPerSecond : walkSpeedMetersPerSecond);

                Quaternion facing = Quaternion.LookRotation(direction, Vector3.up);
                transform.rotation = Quaternion.RotateTowards(transform.rotation, facing, turnDegreesPerSecond * Time.deltaTime);
            }

            verticalSpeed = controller.isGrounded ? -1f : verticalSpeed - gravityMetersPerSecondSquared * Time.deltaTime;
            move.y = verticalSpeed;
            controller.Move(move * Time.deltaTime);
        }

        private static Vector2 ReadMoveInput()
        {
            Keyboard keyboard = Keyboard.current;
            if (keyboard == null)
            {
                return Vector2.zero;
            }

            float x = Axis(keyboard.dKey.isPressed || keyboard.rightArrowKey.isPressed, keyboard.aKey.isPressed || keyboard.leftArrowKey.isPressed);
            float y = Axis(keyboard.wKey.isPressed || keyboard.upArrowKey.isPressed, keyboard.sKey.isPressed || keyboard.downArrowKey.isPressed);
            return new Vector2(x, y);
        }

        private static float Axis(bool positive, bool negative)
        {
            return (positive ? 1f : 0f) - (negative ? 1f : 0f);
        }
    }
}
