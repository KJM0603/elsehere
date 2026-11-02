using TMPro;
using UnityEngine;

namespace A305.Theme
{
    /// <summary>화면 요소가 테마에서 맡는 역할. 역할마다 쓰는 그림·색·글꼴이 정해진다.</summary>
    public enum UiThemeRole
    {
        None,
        Panel,
        Card,
        IconButton,
        PillButton,
        Badge,
        Input,
        Title,
        Body,
        Muted,
        Caption,
        Accent,
        Control,

        // 메뉴 목록의 한 줄(바탕 없이 아이콘·이름). 역할은 숫자로 저장되므로 새 역할은 끝에 더한다.
        MenuItem,

        // 입구 화면처럼 창 뒤를 채우는 배경. 흰 창과 구분되도록 강조색을 엷게 깐다.
        Backdrop,

        // 대화창처럼 장면 위에 깔리는 어두운 그라데이션과 그 위의 반투명 조작·밝은 글자
        Scrim,
        GhostControl,
        GhostInput,
        TitleOnDark,
        BodyOnDark,
        AccentOnDark,

        // HUD 메뉴(≡) 버튼 옆 아날로그 시계. 버튼과 같은 바탕 위에 눈금·바늘을 그린다.
        Clock,
    }

    /// <summary>버튼 색의 쓰임. 테마마다 실제 색을 따로 정한다.</summary>
    public enum UiTone
    {
        Neutral,
        Primary,
        Secondary,
        Accent,
        Positive,
    }

    /// <summary>
    /// 화면 디자인의 그림·색·글꼴·재질. 본문은 서비스 기본 글꼴, 제목·버튼 이름은 둥근 제목 글꼴로 쓴다.
    /// 창·카드·입력칸은 뒤 화면을 흐리게 비추는 유리 재질로, 버튼은 입체 재질로 그린다.
    /// </summary>
    [CreateAssetMenu(fileName = "UiTheme", menuName = "A305/Theme/Theme")]
    public sealed class UiThemeDefinition : ScriptableObject
    {
        [SerializeField]
        private UiThemeId id;

        [SerializeField]
        private string displayName;

        [SerializeField]
        private string description;

        [Header("글꼴과 글자색")]
        [SerializeField]
        [Tooltip("제목·버튼 이름에 쓰는 글꼴")]
        private TMP_FontAsset titleFont;

        [SerializeField]
        [Tooltip("제목·버튼 이름·배지에 쓰는 둥근 글꼴. 비우면 위 글꼴을 쓴다.")]
        private TMP_FontAsset displayFont;

        [SerializeField]
        private Color ink = Color.black;

        [SerializeField]
        private Color mutedInk = Color.gray;

        [SerializeField]
        [Tooltip("상태·과제처럼 눈에 띄어야 하는 짧은 글")]
        private Color accentInk = Color.blue;

        [Header("창")]
        [SerializeField]
        [Tooltip("창·카드·입력칸에 쓰는 유리 재질. 비우면 그림을 그대로 그린다.")]
        private Material glassMaterial;

        [SerializeField]
        private Sprite panelSprite;

        [SerializeField]
        [Tooltip(
            "창·카드·입력칸 그림에서 그림자를 그리는 바깥 여백(가로, 세로). 이만큼 넓혀 그려 유리 모양을 칸에 맞춘다."
        )]
        private Vector2 panelBleed;

        [SerializeField]
        private Vector2 cardBleed;

        [SerializeField]
        private Vector2 inputBleed;

        [SerializeField]
        [Tooltip("창 그림에 곱하는 색. 구름 유리는 투명도를 여기서 정한다.")]
        private Color panelTint = Color.white;

        [SerializeField]
        private Sprite cardSprite;

        [SerializeField]
        private Color cardTint = Color.white;

        [SerializeField]
        private Sprite inputSprite;

        [Header("버튼")]
        [SerializeField]
        [Tooltip("버튼·배지에 쓰는 입체 재질. 비우면 그림을 그대로 그린다.")]
        private Material popMaterial;

        [SerializeField]
        [Tooltip("흰색 바탕 그림. 버튼 쓰임 색을 곱해 칠한다.")]
        private Sprite buttonSprite;

        [SerializeField]
        [Tooltip("버튼 위에 겹치는 테두리·그림자. 없으면 겹치지 않는다.")]
        private Sprite buttonOutlineSprite;

        [SerializeField]
        [Tooltip("버튼·알약 그림에서 두께와 그림자를 그리는 바깥 여백(가로, 세로)")]
        private Vector2 buttonBleed;

        [SerializeField]
        private Vector2 pillBleed;

        [SerializeField]
        private Sprite pillSprite;

        [SerializeField]
        private Sprite pillOutlineSprite;

        [SerializeField]
        private Sprite badgeSprite;

        [SerializeField]
        private Color badgeColor = Color.red;

        [SerializeField]
        [Tooltip("UiTone 순서대로: Neutral, Primary, Secondary, Accent, Positive")]
        private Color[] toneColors = new Color[5];

        [SerializeField]
        [Tooltip("UiTone 순서대로. 색 버튼 위 글자색")]
        private Color[] toneInks = new Color[5];

        [Header("어두운 바탕")]
        [SerializeField]
        [Tooltip(
            "대화창 아래에 까는 그라데이션. 흰 그림의 투명도가 위로 갈수록 옅어지고 아래 색을 곱한다."
        )]
        private Sprite scrimSprite;

        [SerializeField]
        private Color scrimColor = new Color32(43, 28, 20, 255);

        [SerializeField]
        [Tooltip("어두운 바탕 위의 반투명 버튼·입력칸. 흰 테두리와 위쪽 하이라이트가 있다.")]
        private Sprite ghostSprite;

        [SerializeField]
        private UiIconSet icons;

        [SerializeField]
        [Tooltip("퀘스트 수첩 마을 지도의 색")]
        private TownMapColors townMap = new TownMapColors();

        public UiThemeId Id => id;
        public string DisplayName => displayName;
        public string Description => description;
        public TMP_FontAsset TitleFont => titleFont;
        public TMP_FontAsset DisplayFont => displayFont != null ? displayFont : titleFont;
        public Material GlassMaterial => glassMaterial;
        public Material PopMaterial => popMaterial;
        public Vector2 PanelBleed => panelBleed;
        public Vector2 CardBleed => cardBleed;
        public Vector2 InputBleed => inputBleed;
        public Vector2 ButtonBleed => buttonBleed;
        public Vector2 PillBleed => pillBleed;
        public Color Ink => ink;
        public Color MutedInk => mutedInk;
        public Color AccentInk => accentInk;
        public Sprite PanelSprite => panelSprite;
        public Color PanelTint => panelTint;
        public Sprite CardSprite => cardSprite;
        public Color CardTint => cardTint;
        public Sprite InputSprite => inputSprite;
        public Sprite ButtonSprite => buttonSprite;
        public Sprite ButtonOutlineSprite => buttonOutlineSprite;
        public Sprite PillSprite => pillSprite;
        public Sprite PillOutlineSprite => pillOutlineSprite;
        public Sprite BadgeSprite => badgeSprite;
        public Color BadgeColor => badgeColor;
        public UiIconSet Icons => icons;
        public TownMapColors TownMap => townMap;
        public Sprite ScrimSprite => scrimSprite;
        public Color ScrimColor => scrimColor;
        public Sprite GhostSprite => ghostSprite;

        public Color ToneColor(UiTone tone) => Pick(toneColors, tone, Color.white);

        public Color ToneInk(UiTone tone) => Pick(toneInks, tone, ink);

        private static Color Pick(Color[] colors, UiTone tone, Color fallback) =>
            (int)tone < colors.Length ? colors[(int)tone] : fallback;
    }
}
