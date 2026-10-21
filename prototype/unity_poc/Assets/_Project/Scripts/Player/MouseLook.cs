using System;
using A305.Npc;
using A305.WebBridge;
using UnityEngine;
using UnityEngine.InputSystem;

namespace A305.Player
{
    /// <summary>
    /// 마우스를 움직이기만 하면 시점이 돈다(클릭 필요 없음). 커서는 숨기고 화면 가운데 조준점을 쓴다.
    /// - 브라우저는 클릭 없이 마우스를 잠글 수 없어 커서가 화면 끝에 닿으면 더 못 돈다. 그래서 끝에 닿아 있는 동안은 그 방향으로 계속 돈다.
    /// - 빈 곳을 클릭하면 마우스를 잠가 끝없이 돌릴 수 있다. 조준점에 NPC가 있을 때 클릭하면 말 걸기(멀면 걸어가서).
    /// - Esc: 잠시 멈추고 커서를 보인다. 다시 클릭하면 이어진다. 대화 중에는 멈춘다(Suspend).
    /// 웹 프로토타입(mvp_web)의 조준점·말 걸기·올려다보기·휠 확대를 옮기고, 클릭 없이 도는 방식과 낮춘 감도는 사용자 요청(2026-10-21)이다.
    /// 커서가 캔버스 안에 있는지와 실제 잠금 상태는 페이지가 알려 준다(pointer_inside, pointer_lock).
    /// </summary>
    public class MouseLook : MonoBehaviour
    {
        [SerializeField]
        [Min(0f)]
        [Tooltip("가로 감도. 웹 프로토타입 0.17°/px가 너무 빠르다는 의견으로 약 35% 낮춤")]
        private float lookDegreesPerPixel = 0.11f;

        [SerializeField]
        [Min(0f)]
        [Tooltip("세로 감도 비율 (웹 프로토타입 0.003 / 0.0042)")]
        private float pitchRatio = 0.71f;

        [SerializeField]
        [Min(0f)]
        [Tooltip("커서가 화면 끝에 닿아 있을 때 계속 도는 속도")]
        private float edgeTurnDegreesPerSecond = 80f;

        [SerializeField]
        [Range(0f, 0.2f)]
        [Tooltip("화면 폭에서 '끝'으로 보는 비율")]
        private float edgeMarginRatio = 0.015f;

        [SerializeField]
        [Min(0f)]
        private float zoomMetersPerNotch = 0.4f;

        [SerializeField]
        [Min(0f)]
        private float aimRangeMeters = 20f;

        private FollowCamera followCamera;
        private Camera viewCamera;
        private BrowserBridge bridge;
        private Func<NpcTalkTarget, bool> isNear;
        private bool pointerInside = !BrowserBridge.IsAvailable;
        private bool locked;
        private bool paused;
        private bool suspended;
        private NpcTalkTarget aimed;
        private bool aimedNear;
        private string sentMode = "";

        public event Action<NpcTalkTarget> NpcClicked;

        public void Initialize(FollowCamera follow, Camera cameraForAim, BrowserBridge browserBridge, Func<NpcTalkTarget, bool> nearCheck)
        {
            followCamera = follow;
            viewCamera = cameraForAim;
            bridge = browserBridge;
            isNear = nearCheck;
            bridge.MessageReceived += OnBrowserMessage;
            ApplyMode();
        }

        /// <summary>대화가 열리면 잠금을 풀고 멈춘다.</summary>
        public void Suspend()
        {
            suspended = true;
            Unlock();
            SetAim(null);
            ApplyMode();
        }

        public void Resume()
        {
            suspended = false;
            paused = false;
            ApplyMode();
        }

        private bool IsLooking => !suspended && !paused && (locked || pointerInside);

        private void Update()
        {
            Mouse mouse = Mouse.current;
            if (followCamera == null || mouse == null || suspended)
            {
                return;
            }

            float scroll = mouse.scroll.ReadValue().y;
            if (Mathf.Abs(scroll) > 0.01f)
            {
                followCamera.Zoom(-Mathf.Sign(scroll) * zoomMetersPerNotch);
            }

            if (paused)
            {
                if (mouse.leftButton.wasPressedThisFrame && pointerInside)
                {
                    paused = false;
                    ApplyMode();
                }

                return;
            }

            if (!IsLooking)
            {
                return;
            }

            Vector2 delta = mouse.delta.ReadValue();
            float yaw = delta.x * lookDegreesPerPixel + EdgeTurn(mouse) * Time.deltaTime;
            followCamera.Look(yaw, -delta.y * lookDegreesPerPixel * pitchRatio);
            UpdateAim();

            if (!locked && Keyboard.current != null && Keyboard.current.escapeKey.wasPressedThisFrame)
            {
                Pause();
                return;
            }

            if (mouse.leftButton.wasPressedThisFrame)
            {
                if (aimed != null)
                {
                    NpcClicked?.Invoke(aimed);
                }
                else if (!locked)
                {
                    // WebGL은 사용자 입력 안에서만 잠글 수 있어, 누른 프레임에 요청하면 같은 클릭의 mouseup에서 잠긴다
                    Cursor.lockState = CursorLockMode.Locked;
                }
            }
        }

        // 잠기지 않은 채 커서가 화면 왼쪽·오른쪽 끝에 닿아 있으면 그쪽으로 계속 돈다
        private float EdgeTurn(Mouse mouse)
        {
            if (locked)
            {
                return 0f;
            }

            float x = mouse.position.ReadValue().x;
            float margin = Screen.width * edgeMarginRatio;
            if (x <= margin)
            {
                return -edgeTurnDegreesPerSecond;
            }

            return x >= Screen.width - margin ? edgeTurnDegreesPerSecond : 0f;
        }

        private void Pause()
        {
            paused = true;
            Unlock();
            SetAim(null);
            ApplyMode();
        }

        private void Unlock()
        {
            locked = false;
            Cursor.lockState = CursorLockMode.None;
        }

        // 커서는 둘러보는 동안 숨기고, 멈춤·대화 중에는 보인다. 페이지에는 조준점 표시 여부를 알린다.
        private void ApplyMode()
        {
            string mode = suspended || paused ? "off" : locked ? "locked" : "free";
            Cursor.visible = mode == "off";
            if (mode != sentMode)
            {
                sentMode = mode;
                bridge.Send(new BrowserCommand { cmd = "look_mode", text = mode });
            }
        }

        private void OnBrowserMessage(BrowserMessage message)
        {
            switch (message.type)
            {
                case "pointer_lock":
                {
                    bool wasLocked = locked;
                    locked = message.active;
                    if (wasLocked && !locked && !suspended)
                    {
                        // 브라우저 Esc로 잠금이 풀린 것: Esc는 '잠시 멈춤'
                        Pause();
                    }

                    ApplyMode();
                    break;
                }
                case "pointer_inside":
                    pointerInside = message.active;
                    if (!pointerInside)
                    {
                        SetAim(null);
                    }

                    break;
            }
        }

        private void UpdateAim()
        {
            SetAim(NpcUnder(new Vector2(Screen.width / 2f, Screen.height / 2f)));
        }

        private void SetAim(NpcTalkTarget target)
        {
            bool near = target != null && isNear(target);
            if (target == aimed && near == aimedNear)
            {
                return;
            }

            aimed = target;
            aimedNear = near;
            bridge.Send(
                new BrowserCommand
                {
                    cmd = "aim",
                    npcId = target != null ? target.NpcId : "",
                    text = near ? "near" : "far",
                }
            );
        }

        private NpcTalkTarget NpcUnder(Vector2 screenPoint)
        {
            Ray ray = viewCamera.ScreenPointToRay(screenPoint);
            if (Physics.Raycast(ray, out RaycastHit hit, aimRangeMeters, Physics.DefaultRaycastLayers, QueryTriggerInteraction.Ignore))
            {
                return hit.collider.GetComponentInParent<NpcTalkTarget>();
            }

            return null;
        }
    }
}
