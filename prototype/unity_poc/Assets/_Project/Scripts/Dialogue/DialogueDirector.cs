using System;
using System.Collections.Generic;
using A305.Npc;
using A305.Player;
using A305.WebBridge;
using UnityEngine;
using UnityEngine.InputSystem;

namespace A305.Dialogue
{
    /// <summary>
    /// 탐험(3인칭) ↔ 대화(1인칭) 전환을 맡는다. 대화 내용·음성·입력은 페이지의 HTML 대화창이 맡고,
    /// 여기는 누구와 말할 수 있는지 알리고(talk_hint), F 또는 조준점·클릭(MouseLook)으로 대화를 열고(dialogue_open),
    /// 브라우저가 대화를 닫았다고 알리면(dialogue_closed) 카메라와 이동을 되돌린다.
    /// </summary>
    public class DialogueDirector : MonoBehaviour
    {
        [SerializeField]
        [Min(0f)]
        private float talkRangeMeters = 1.9f;

        [SerializeField]
        [Range(0f, 180f)]
        private float talkConeDegrees = 80f;

        [SerializeField]
        [Min(0f)]
        [Tooltip("행인이 먼저 말을 거는 거리")]
        private float callOutRangeMeters = 3.5f;

        [SerializeField]
        [Min(0f)]
        [Tooltip("이만큼 멀어지면 행인이 다시 말을 걸 수 있다")]
        private float callOutResetMeters = 10f;

        private BrowserBridge bridge;
        private ThirdPersonMover player;
        private FollowCamera followCamera;
        private MouseLook mouseLook;
        private Func<Vector3, Vector3, List<Vector3>> pathTo;
        private NpcTalkTarget[] npcs;
        private Renderer[] playerRenderers;
        private NpcTalkTarget hinted;
        private NpcTalkTarget talking;

        public void Initialize(
            BrowserBridge browserBridge,
            ThirdPersonMover playerMover,
            FollowCamera camera,
            MouseLook look,
            Func<Vector3, Vector3, List<Vector3>> pathFinder,
            NpcTalkTarget[] talkTargets
        )
        {
            bridge = browserBridge;
            player = playerMover;
            followCamera = camera;
            mouseLook = look;
            pathTo = pathFinder;
            npcs = talkTargets;
            playerRenderers = player.GetComponentsInChildren<Renderer>();
            bridge.MessageReceived += OnBrowserMessage;
            mouseLook.NpcClicked += OnNpcClicked;
        }

        /// <summary>조준점·클릭으로 고를 때의 '가까움': 앞을 보고 있지 않아도 손 닿을 거리면 바로 말을 건다.</summary>
        public bool IsWithinReach(NpcTalkTarget npc)
        {
            float reach = npc.CallsOutFirst && npc.HasCalledOut ? callOutRangeMeters : talkRangeMeters * 1.15f;
            return Vector3.Distance(npc.transform.position, player.transform.position) <= reach;
        }

        // 클릭한 NPC가 가까우면 말 걸기, 멀면 앞까지 걸어가서 말 걸기 (웹 프로토타입 clickAt과 같음)
        private void OnNpcClicked(NpcTalkTarget npc)
        {
            if (talking != null)
            {
                return;
            }

            if (IsWithinReach(npc))
            {
                StartDialogue(npc, npc.HasCalledOut ? "npc_called" : "player");
                return;
            }

            Vector3 approach = npc.transform.position + npc.transform.forward * 1.3f;
            player.WalkTo(
                pathTo(player.transform.position, approach),
                () =>
                {
                    if (talking == null && IsWithinReach(npc))
                    {
                        StartDialogue(npc, "player");
                    }
                }
            );
        }

        private void Update()
        {
            if (bridge == null)
            {
                return;
            }

            Keyboard keyboard = Keyboard.current;

            if (talking != null)
            {
                if (keyboard != null && keyboard.escapeKey.wasPressedThisFrame)
                {
                    bridge.Send(new BrowserCommand { cmd = "dialogue_close" });
                }

                return;
            }

            CallOutWhenNear();

            NpcTalkTarget nearest = FindTalkable();
            if (nearest != hinted)
            {
                hinted = nearest;
                bridge.Send(new BrowserCommand { cmd = "talk_hint", npcId = hinted != null ? hinted.NpcId : "" });
            }

            if (hinted != null && keyboard != null && keyboard.fKey.wasPressedThisFrame)
            {
                StartDialogue(hinted, hinted.HasCalledOut ? "npc_called" : "player");
            }
        }

        private void CallOutWhenNear()
        {
            foreach (NpcTalkTarget npc in npcs)
            {
                if (!npc.CallsOutFirst)
                {
                    continue;
                }

                float distance = Vector3.Distance(npc.transform.position, player.transform.position);
                if (!npc.HasCalledOut && distance < callOutRangeMeters)
                {
                    npc.HasCalledOut = true;
                    npc.FaceTowards(player.transform.position);
                    bridge.Send(new BrowserCommand { cmd = "npc_called", npcId = npc.NpcId });
                }
                else if (npc.HasCalledOut && distance > callOutResetMeters)
                {
                    npc.HasCalledOut = false;
                }
            }
        }

        // 가까이 앞에 있는 NPC. 먼저 말을 건 행인은 조금 멀거나 옆에 있어도 바로 대답할 수 있다.
        private NpcTalkTarget FindTalkable()
        {
            NpcTalkTarget best = null;
            float bestDistance = float.MaxValue;
            Vector3 position = player.transform.position;

            foreach (NpcTalkTarget npc in npcs)
            {
                Vector3 toNpc = Vector3.ProjectOnPlane(npc.transform.position - position, Vector3.up);
                float distance = toNpc.magnitude;
                bool called = npc.CallsOutFirst && npc.HasCalledOut;
                bool inFront = Vector3.Angle(player.transform.forward, toNpc) <= talkConeDegrees / 2f;
                bool reachable = called ? distance <= callOutRangeMeters : distance <= talkRangeMeters && inFront;
                if (reachable && distance < bestDistance)
                {
                    best = npc;
                    bestDistance = distance;
                }
            }

            return best;
        }

        private void StartDialogue(NpcTalkTarget npc, string trigger)
        {
            talking = npc;
            hinted = null;
            player.CancelWalk();
            player.MovementLocked = true;
            mouseLook.Suspend();

            Vector3 toNpc = Vector3.ProjectOnPlane(npc.transform.position - player.transform.position, Vector3.up);
            player.transform.rotation = Quaternion.LookRotation(toNpc, Vector3.up);
            npc.FaceTowards(player.transform.position);
            SetPlayerVisible(false);

            Vector3 eye = player.transform.position + Vector3.up * (PlaceholderDollBuilder.HeadCenterMeters + 0.05f);
            followCamera.FocusOn(eye, npc.HeadPosition);

            bridge.Send(new BrowserCommand { cmd = "talk_hint", npcId = "" });
            bridge.Send(new BrowserCommand { cmd = "dialogue_open", npcId = npc.NpcId, text = trigger });
        }

        private void EndDialogue()
        {
            talking.SetSpeaking(false);
            talking = null;
            player.MovementLocked = false;
            SetPlayerVisible(true);
            followCamera.Release();
            mouseLook.Resume();
        }

        private void OnBrowserMessage(BrowserMessage message)
        {
            switch (message.type)
            {
                case "dialogue_closed":
                    if (talking != null)
                    {
                        EndDialogue();
                    }

                    break;
                case "npc_speaking":
                {
                    NpcTalkTarget speaker = FindNpc(message.npcId);
                    if (speaker != null)
                    {
                        speaker.SetSpeaking(message.active);
                    }

                    break;
                }
                case "debug_talk":
                {
                    // 자동 확인용: 걸어가지 않고 NPC 앞으로 옮겨 대화를 연다
                    NpcTalkTarget target = FindNpc(message.npcId);
                    if (target != null && talking == null)
                    {
                        MovePlayerTo(target.transform.position + target.transform.forward * 1.4f);
                        StartDialogue(target, "debug");
                    }

                    break;
                }
            }
        }

        private NpcTalkTarget FindNpc(string npcId)
        {
            foreach (NpcTalkTarget npc in npcs)
            {
                if (npc.NpcId == npcId)
                {
                    return npc;
                }
            }

            return null;
        }

        private void MovePlayerTo(Vector3 position)
        {
            // CharacterController가 켜져 있으면 transform 이동이 다음 Move에서 되돌려진다
            var controller = player.GetComponent<CharacterController>();
            controller.enabled = false;
            player.transform.position = position;
            controller.enabled = true;
        }

        private void SetPlayerVisible(bool visible)
        {
            foreach (Renderer playerRenderer in playerRenderers)
            {
                playerRenderer.enabled = visible;
            }
        }
    }
}
