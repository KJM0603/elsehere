using UnityEngine;

namespace A305.Npc
{
    /// <summary>
    /// 인물 디자인 시트 "elsehere NEIGHBORS"의 R1~R6을 머리 모양·옷·색만 맞춘 프리셋.
    /// 색은 시트에서 눈으로 고른 값이며 확정 팔레트가 아니다. (첫 시트 B1~B4는 이 시트로 바뀌었다, 2026-10-21)
    /// </summary>
    public static class PlaceholderDollLooks
    {
        public static readonly Color Sage = Hex("#9DAA8F");
        public static readonly Color DeepSage = Hex("#7F8C74");
        public static readonly Color Cream = Hex("#EFE8DA");
        public static readonly Color Rose = Hex("#C9928A");
        public static readonly Color Taupe = Hex("#A39689");
        public static readonly Color Charcoal = Hex("#55554D");
        public static readonly Color ShoeCream = Hex("#E9E1D2");

        // R1: 모래빛 웨이브 머리·주근깨, 세이지 재킷, 크림 상의, 웜그레이 와이드 바지
        public static readonly PlaceholderDollLook R1 = new PlaceholderDollLook(
            "R1",
            skin: Hex("#F2CDB0"),
            hair: Hex("#C8A57A"),
            hairStyle: DollHairStyle.Wavy,
            top: Cream,
            sleeves: Sage,
            bottom: Hex("#A29A90"),
            shoes: ShoeCream,
            outerWear: DollOuterWear.Jacket,
            outerWearColor: Sage,
            freckles: true
        );

        // R2: 적갈색 단발, 크림 칼라의 로즈 셔츠, 크림 와이드 바지
        public static readonly PlaceholderDollLook R2 = new PlaceholderDollLook(
            "R2",
            skin: Hex("#F4D3BD"),
            hair: Hex("#A95F45"),
            hairStyle: DollHairStyle.Bob,
            top: Rose,
            sleeves: Rose,
            bottom: Cream,
            shoes: Hex("#B9A99B"),
            collar: true,
            heightScale: 0.97f,
            widthScale: 0.95f
        );

        // R3: 어깨까지 오는 검은 생머리, 슬레이트 블루 셔츠, 크림 와이드 바지
        public static readonly PlaceholderDollLook R3 = new PlaceholderDollLook(
            "R3",
            skin: Hex("#F1CBAE"),
            hair: Hex("#2E2925"),
            hairStyle: DollHairStyle.Long,
            top: Hex("#8197B3"),
            sleeves: Hex("#8197B3"),
            bottom: Cream,
            shoes: ShoeCream,
            heightScale: 0.98f,
            widthScale: 0.95f
        );

        // R4: 곱슬 머리, 크림 셔츠(칼라)에 세이지 앞치마, 올리브 차콜 바지 — 카페 직원
        public static readonly PlaceholderDollLook R4 = new PlaceholderDollLook(
            "R4",
            skin: Hex("#7A4E36"),
            hair: Hex("#2A2320"),
            hairStyle: DollHairStyle.Curly,
            top: Cream,
            sleeves: Cream,
            bottom: Hex("#6F6F64"),
            shoes: ShoeCream,
            outerWear: DollOuterWear.Apron,
            outerWearColor: Sage,
            collar: true,
            widthScale: 1.15f
        );

        // R5: 검은 웨이브 머리를 뒤로 묶음, 크림 블라우스(칼라), 세이지 와이드 바지
        public static readonly PlaceholderDollLook R5 = new PlaceholderDollLook(
            "R5",
            skin: Hex("#C99A78"),
            hair: Hex("#2B2420"),
            hairStyle: DollHairStyle.Ponytail,
            top: Cream,
            sleeves: Cream,
            bottom: Sage,
            shoes: Hex("#B9A99B"),
            collar: true,
            heightScale: 0.99f
        );

        // R6: 은발·둥근 안경, 크림 깃의 세이지 카디건, 토프 바지 — 노년 이웃
        public static readonly PlaceholderDollLook R6 = new PlaceholderDollLook(
            "R6",
            skin: Hex("#EDC8A8"),
            hair: Hex("#B7B4AF"),
            hairStyle: DollHairStyle.Soft,
            top: Cream,
            sleeves: Sage,
            bottom: Taupe,
            shoes: ShoeCream,
            outerWear: DollOuterWear.Jacket,
            outerWearColor: Sage,
            collar: true,
            glasses: true,
            heightScale: 0.95f,
            widthScale: 1.05f
        );

        public static PlaceholderDollLook[] All => new[] { R1, R2, R3, R4, R5, R6 };

        public static Color Hex(string html)
        {
            return ColorUtility.TryParseHtmlString(html, out Color color) ? color : Color.magenta;
        }
    }
}
