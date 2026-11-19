using System.Collections.Generic;
using A305.Dialogue;
using A305.World;
using UnityEngine;

namespace A305.Npc
{
    /// <summary>
    /// 경찰서 창구. 신고인지와 장소는 서버의 의도 판정이 문맥으로 고르고, 신고를 받은 턴 응답에 출동할 장소가 온다
    /// (<see cref="DialogueController.PoliceDispatchRequested"/>). 창구는 화면 위쪽 상태 판에 접수 내용을 보여 주고,
    /// 경찰서는 마을과 다른 장면이라 대화를 마치면 신고를 남겨 둔다(<see cref="PoliceDispatchOrder"/>). 밖으로 나와 마을이 열리면
    /// 신고를 받은 그 경찰관이 경찰서 옆 순찰차를 직접 몰고 그 장소로(장소가 없으면 본길 순찰로) 출동한다.
    /// 무례로 센 말이나 신고가 아닌 말에는 서버가 출동 장소를 보내지 않는다.
    /// </summary>
    public sealed class PoliceReportDesk : MonoBehaviour
    {
        [SerializeField]
        [Tooltip("창구에 선 경찰관")]
        private NpcIdentity officer;

        [SerializeField]
        [Tooltip("신고를 받을 수 있는 장소와 화면 이름. 순찰차의 출동 장소와 같은 목록이다.")]
        private List<TaxiDestination> destinations = new List<TaxiDestination>();

        [SerializeField]
        private DialogueController dialogue;

        [SerializeField]
        private DialoguePanelView panel;

        private bool hasReport;
        private string reportedPlace;
        private bool showingStatus;

        /// <summary>이 창구에서 신고를 받는 경찰관의 NPC 코드</summary>
        public string OfficerCode => officer != null ? officer.Code : null;

        private void Awake()
        {
            if (officer == null || dialogue == null || panel == null)
            {
                Debug.LogError($"{name}의 PoliceReportDesk 연결이 비어 있습니다.", this);
                enabled = false;
            }
        }

        private void OnEnable()
        {
            if (dialogue == null)
                return;
            dialogue.PoliceDispatchRequested += TakeReport;
            dialogue.Ended += OnDialogueEnded;
        }

        private void OnDisable()
        {
            if (dialogue == null)
                return;
            dialogue.PoliceDispatchRequested -= TakeReport;
            dialogue.Ended -= OnDialogueEnded;
        }

        /// <summary>서버가 받은 신고를 접수한다. 대화를 마치면 출동 신고로 남긴다.</summary>
        /// <param name="placeCode">출동할 마을 장소 코드. null이면 본길을 순찰한다.</param>
        public void TakeReport(string npcCode, string placeCode)
        {
            if (npcCode != officer.Code)
                return;
            hasReport = true;
            reportedPlace = placeCode;
            if (PoliceDispatchOrder.IsPending)
            {
                Show("신고 접수 · 순찰차가 이미 출동하기로 했어요");
                return;
            }
            string placeName = destinations
                .Find(destination => destination.Code == placeCode)
                ?.DisplayName;
            Show(
                placeName != null
                    ? $"신고 접수 · {placeName} · 대화를 마치면 경찰관이 순찰차로 출동해요"
                    : "신고 접수 · 대화를 마치면 경찰관이 순찰차로 본길을 순찰해요"
            );
        }

        private void OnDialogueEnded(string npcCode)
        {
            if (npcCode != officer.Code)
                return;
            if (hasReport)
                PoliceDispatchOrder.TryRequest(reportedPlace, officer.Code);
            hasReport = false;
            reportedPlace = null;
            if (showingStatus)
            {
                showingStatus = false;
                panel.SetVehicleStatus(null);
            }
        }

        private void Show(string message)
        {
            showingStatus = true;
            panel.SetVehicleStatus(message);
        }
    }
}
