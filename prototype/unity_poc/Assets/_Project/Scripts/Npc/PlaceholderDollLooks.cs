using UnityEngine;

namespace A305.Npc
{
    /// <summary>
    /// 인물 디자인 시트(elsehere / B · OPEN DOOR)의 B1~B4를 비율·색만 맞춘 프리셋.
    /// 색은 시트에서 눈으로 고른 값이며 확정 팔레트가 아니다.
    /// </summary>
    public static class PlaceholderDollLooks
    {
        public static readonly Color Sage = Hex("#9DAA8F");
        public static readonly Color DeepSage = Hex("#7F8C74");
        public static readonly Color Cream = Hex("#EFE8DA");
        public static readonly Color Rose = Hex("#C99087");
        public static readonly Color Taupe = Hex("#9C8A80");
        public static readonly Color Charcoal = Hex("#55554D");
        public static readonly Color ShoeCream = Hex("#E9E1D2");

        // B1: 검은 웨이브 머리, 세이지 재킷, 크림 상의·바지
        public static readonly PlaceholderDollLook B1 = new PlaceholderDollLook(
            "B1",
            skin: Hex("#F0C9AA"),
            hair: Hex("#3E3732"),
            hairStyle: DollHairStyle.Swept,
            top: Cream,
            sleeves: Sage,
            bottom: Cream,
            shoes: ShoeCream,
            outerWear: DollOuterWear.None,
            outerWearColor: Sage,
            heightScale: 1.02f,
            widthScale: 1f
        );

        // B2: 적갈색 단발, 로즈 셔츠, 토프 와이드 바지
        public static readonly PlaceholderDollLook B2 = new PlaceholderDollLook(
            "B2",
            skin: Hex("#F3D2BA"),
            hair: Hex("#B0644A"),
            hairStyle: DollHairStyle.Bob,
            top: Rose,
            sleeves: Rose,
            bottom: Taupe,
            shoes: ShoeCream,
            outerWear: DollOuterWear.None,
            outerWearColor: Rose,
            heightScale: 0.97f,
            widthScale: 0.95f
        );

        // B3: 곱슬 머리, 크림 셔츠에 세이지 앞치마, 차콜 바지
        public static readonly PlaceholderDollLook B3 = new PlaceholderDollLook(
            "B3",
            skin: Hex("#7A4E36"),
            hair: Hex("#2C2522"),
            hairStyle: DollHairStyle.Curly,
            top: Cream,
            sleeves: Cream,
            bottom: Charcoal,
            shoes: ShoeCream,
            outerWear: DollOuterWear.Apron,
            outerWearColor: Sage,
            heightScale: 1f,
            widthScale: 1.18f
        );

        // B4: 은발, 긴 세이지 카디건, 토프 긴 치마바지
        public static readonly PlaceholderDollLook B4 = new PlaceholderDollLook(
            "B4",
            skin: Hex("#EDC8A8"),
            hair: Hex("#B9B6B1"),
            hairStyle: DollHairStyle.Soft,
            top: Cream,
            sleeves: DeepSage,
            bottom: Taupe,
            shoes: Hex("#8E7A6E"),
            outerWear: DollOuterWear.LongCardigan,
            outerWearColor: DeepSage,
            heightScale: 0.95f,
            widthScale: 1.05f
        );

        public static PlaceholderDollLook[] All => new[] { B1, B2, B3, B4 };

        public static Color Hex(string html)
        {
            return ColorUtility.TryParseHtmlString(html, out Color color) ? color : Color.magenta;
        }
    }
}
