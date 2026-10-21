using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.InputSystem;

namespace A305.Player
{
    /// <summary>
    /// WASD(방향키)로 카메라 기준 이동, Shift로 달리기. 대화 중에는 MovementLocked로 멈춘다.
    /// WalkTo로 지점들을 차례로 걸어갈 수 있다(조준점으로 먼 NPC를 클릭했을 때). 키를 누르거나 막히면 멈춘다.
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

        [SerializeField]
        [Min(0.01f)]
        [Tooltip("이 시간 동안 거의 못 움직이면 걸어가기를 멈춘다")]
        private float stuckCheckSeconds = 0.6f;

        private readonly Queue<Vector3> waypoints = new Queue<Vector3>();
        private CharacterController controller;
        private Transform cameraTransform;
        private float verticalSpeed;
        private Action onArrived;
        private float stuckTimer;
        private Vector3 stuckCheckPosition;

        public bool MovementLocked { get; set; }

        public void Initialize(Transform followCamera)
        {
            cameraTransform = followCamera;
        }

        public void WalkTo(IEnumerable<Vector3> points, Action arrived)
        {
            waypoints.Clear();
            foreach (Vector3 point in points)
            {
                waypoints.Enqueue(point);
            }

            onArrived = arrived;
            stuckTimer = 0f;
            stuckCheckPosition = transform.position;
        }

        public void CancelWalk()
        {
            waypoints.Clear();
            onArrived = null;
        }

        private void Awake()
        {
            controller = GetComponent<CharacterController>();
        }

        private void Update()
        {
            Vector2 input = MovementLocked ? Vector2.zero : ReadMoveInput();
            Vector3 direction = Vector3.zero;
            bool running = Keyboard.current != null && Keyboard.current.shiftKey.isPressed;

            if (input.sqrMagnitude > 0.01f && cameraTransform != null)
            {
                CancelWalk();
                Vector3 forward = Vector3.ProjectOnPlane(cameraTransform.forward, Vector3.up).normalized;
                Vector3 right = Vector3.Cross(Vector3.up, forward);
                direction = (forward * input.y + right * input.x).normalized;
            }
            else if (!MovementLocked && waypoints.Count > 0)
            {
                direction = DirectionToNextWaypoint();
            }

            Vector3 move = direction * (running ? runSpeedMetersPerSecond : walkSpeedMetersPerSecond);
            if (direction.sqrMagnitude > 0.01f)
            {
                Quaternion facing = Quaternion.LookRotation(direction, Vector3.up);
                transform.rotation = Quaternion.RotateTowards(transform.rotation, facing, turnDegreesPerSecond * Time.deltaTime);
            }

            verticalSpeed = controller.isGrounded ? -1f : verticalSpeed - gravityMetersPerSecondSquared * Time.deltaTime;
            move.y = verticalSpeed;
            controller.Move(move * Time.deltaTime);
        }

        private Vector3 DirectionToNextWaypoint()
        {
            Vector3 toTarget = Vector3.ProjectOnPlane(waypoints.Peek() - transform.position, Vector3.up);
            if (toTarget.magnitude < 0.15f)
            {
                waypoints.Dequeue();
                if (waypoints.Count == 0)
                {
                    Action arrived = onArrived;
                    onArrived = null;
                    arrived?.Invoke();
                    return Vector3.zero;
                }

                return DirectionToNextWaypoint();
            }

            stuckTimer += Time.deltaTime;
            if (stuckTimer >= stuckCheckSeconds)
            {
                bool barelyMoved = Vector3.Distance(transform.position, stuckCheckPosition) < 0.1f;
                stuckTimer = 0f;
                stuckCheckPosition = transform.position;
                if (barelyMoved)
                {
                    CancelWalk();
                    return Vector3.zero;
                }
            }

            return toTarget.normalized;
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
