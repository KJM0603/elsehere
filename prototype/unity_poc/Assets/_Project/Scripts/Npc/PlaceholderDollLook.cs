using System;
using UnityEngine;

namespace A305.Npc
{
    public enum DollHairStyle
    {
        Wavy,
        Bob,
        Long,
        Curly,
        Ponytail,
        Soft,
    }

    public enum DollOuterWear
    {
        None,
        Apron,
        Jacket,
    }

    /// <summary>
    /// 임시 인형 한 명의 외형. 실제 모델이 정해지면 이 정의 대신 모델 프리팹을 쓴다.
    /// </summary>
    [Serializable]
    public class PlaceholderDollLook
    {
        [SerializeField]
        private string displayName = "Doll";

        [SerializeField]
        private Color skin = Color.white;

        [SerializeField]
        private Color hair = Color.black;

        [SerializeField]
        private DollHairStyle hairStyle;

        [SerializeField]
        private Color top = Color.white;

        [SerializeField]
        private Color sleeves = Color.white;

        [SerializeField]
        private Color bottom = Color.gray;

        [SerializeField]
        private Color shoes = Color.white;

        [SerializeField]
        private DollOuterWear outerWear;

        [SerializeField]
        private Color outerWearColor = Color.gray;

        [SerializeField]
        [Tooltip("크림색 둥근 칼라")]
        private bool collar;

        [SerializeField]
        private bool glasses;

        [SerializeField]
        private bool freckles;

        [SerializeField]
        [Range(0.85f, 1.15f)]
        private float heightScale = 1f;

        [SerializeField]
        [Range(0.85f, 1.25f)]
        private float widthScale = 1f;

        public PlaceholderDollLook(
            string displayName,
            Color skin,
            Color hair,
            DollHairStyle hairStyle,
            Color top,
            Color sleeves,
            Color bottom,
            Color shoes,
            DollOuterWear outerWear = DollOuterWear.None,
            Color outerWearColor = default,
            bool collar = false,
            bool glasses = false,
            bool freckles = false,
            float heightScale = 1f,
            float widthScale = 1f
        )
        {
            this.displayName = displayName;
            this.skin = skin;
            this.hair = hair;
            this.hairStyle = hairStyle;
            this.top = top;
            this.sleeves = sleeves;
            this.bottom = bottom;
            this.shoes = shoes;
            this.outerWear = outerWear;
            this.outerWearColor = outerWearColor;
            this.collar = collar;
            this.glasses = glasses;
            this.freckles = freckles;
            this.heightScale = heightScale;
            this.widthScale = widthScale;
        }

        public string DisplayName => displayName;
        public Color Skin => skin;
        public Color Hair => hair;
        public DollHairStyle HairStyle => hairStyle;
        public Color Top => top;
        public Color Sleeves => sleeves;
        public Color Bottom => bottom;
        public Color Shoes => shoes;
        public DollOuterWear OuterWear => outerWear;
        public Color OuterWearColor => outerWearColor;
        public bool Collar => collar;
        public bool Glasses => glasses;
        public bool Freckles => freckles;
        public float HeightScale => heightScale;
        public float WidthScale => widthScale;
    }
}
