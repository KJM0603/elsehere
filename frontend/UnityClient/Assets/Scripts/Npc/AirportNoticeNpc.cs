using A305.Player;
using A305.World;
using UnityEngine;

namespace A305.Npc
{
    public sealed class AirportNoticeNpc : MonoBehaviour
    {
        public const string Message =
            "공항은 현재 개발 중이에요.\n수속과 탑승 서비스는 준비 중이에요.";

        [SerializeField]
        private PlayerMover player;

        [SerializeField]
        private PasserbyOfferView offer;

        [SerializeField]
        private HudNoticeView notice;

        public void ShowNotice() => notice.ShowBriefly(Message);

        private void Update()
        {
            if (player == null || offer == null || notice == null)
                return;
            bool nearby = Vector3.Distance(player.transform.position, transform.position) <= 2.5f;
            if (!nearby || player.IsMovementLocked || offer.IsShowing)
                offer.HideTalkPrompt(this);
            else if (!offer.IsTalkPromptShowing || offer.IsTalkPromptShownBy(this))
                offer.ShowTalkPrompt(this, "공항 안내", ShowNotice, showTalkIcon: false);
        }

        private void OnDisable()
        {
            if (offer != null)
                offer.HideTalkPrompt(this);
        }
    }
}
