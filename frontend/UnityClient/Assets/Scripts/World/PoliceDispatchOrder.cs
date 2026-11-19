using UnityEngine;

namespace A305.World
{
    /// <summary>
    /// 경찰서 창구에서 받은 아직 출발하지 않은 신고 한 건. 경찰서는 마을과 다른 장면이라 창구가 순찰차를 직접 부를 수 없어,
    /// 신고를 여기 남겨 두면 마을이 열릴 때 순찰차(<see cref="PoliceCar"/>)가 가져가 출동한다. 순찰차가 한 대라 한 건만 받는다.
    /// 신고를 받은 경찰관이 직접 운전하므로 그 경찰관도 함께 남긴다.
    /// 게임을 새로 시작하면 비운다.
    /// </summary>
    public static class PoliceDispatchOrder
    {
        private static string place;
        private static string officer;

        /// <summary>순찰차가 아직 가져가지 않은 신고가 있는지</summary>
        public static bool IsPending { get; private set; }

        /// <param name="placeCode">신고한 장소 코드. 장소를 말하지 않았으면 null이고 본길을 순찰한다.</param>
        /// <param name="officerCode">신고를 받아 직접 운전할 경찰관의 NPC 코드. 없으면 null</param>
        /// <returns>새로 받았으면 true, 이미 기다리는 신고가 있어 받지 않았으면 false</returns>
        public static bool TryRequest(string placeCode, string officerCode = null)
        {
            if (IsPending)
            {
                return false;
            }

            place = placeCode;
            officer = officerCode;
            IsPending = true;
            return true;
        }

        /// <summary>기다리는 신고를 가져간다. 가져가면 없어진다.</summary>
        public static bool TryTake(out string placeCode) => TryTake(out placeCode, out _);

        /// <summary>기다리는 신고와 그 신고를 받은 경찰관을 가져간다. 가져가면 없어진다.</summary>
        public static bool TryTake(out string placeCode, out string officerCode)
        {
            placeCode = place;
            officerCode = officer;
            if (!IsPending)
            {
                return false;
            }

            Clear();
            return true;
        }

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        public static void Clear()
        {
            place = null;
            officer = null;
            IsPending = false;
        }
    }
}
