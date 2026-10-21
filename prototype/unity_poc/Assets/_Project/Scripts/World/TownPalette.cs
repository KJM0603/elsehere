using UnityEngine;
using static A305.Npc.PlaceholderDollLooks;

namespace A305.World
{
    /// <summary>
    /// 거리 색. 사용자가 보여 준 참고 그림 "BRICK MAINSTREET v2"(붉은 벽돌 상점가, 크림 장식, 초록 차양,
    /// 하늘색 하늘, 둥근 나무)에서 눈으로 고른 값이다(2026-10-21). 인물 시트의 세이지·크림과 어울리게 채도를 조금 낮췄다.
    /// </summary>
    public static class TownPalette
    {
        public static readonly Color Sky = Hex("#A9D3F0");
        public static readonly Color Ambient = Hex("#ABAEB3");
        public static readonly Color Sun = Hex("#FFF1DE");

        public static readonly Color Brick = Hex("#C4654D");
        public static readonly Color BrickDeep = Hex("#B0553F");
        public static readonly Color Mortar = Hex("#E3CDB4");
        public static readonly Color Sandstone = Hex("#EBD9B8");
        public static readonly Color SandstoneLine = Hex("#D9C4A0");
        public static readonly Color Trim = Hex("#F2E6CC");
        public static readonly Color TrimShade = Hex("#DCCBA9");
        public static readonly Color RoofTop = Hex("#B9AE9C");

        public static readonly Color GlassDay = Hex("#7FA9D1");
        public static readonly Color GlassWarm = Hex("#F5D592");
        public static readonly Color WindowFrame = Hex("#2F4A44");
        public static readonly Color DoorWood = Hex("#6B4A35");

        public static readonly Color AwningGreen = Hex("#2E5E4E");
        public static readonly Color AwningRed = Hex("#C64B42");
        public static readonly Color Navy = Hex("#2C3956");
        public static readonly Color Gold = Hex("#D7B56D");
        public static readonly Color SignText = Hex("#F7EDD6");

        public static readonly Color HouseSiding = Hex("#AFC1D8");
        public static readonly Color HouseSidingLine = Hex("#97ABC6");
        public static readonly Color HouseRoof = Hex("#3D4A68");
        public static readonly Color HouseRoofLine = Hex("#323D57");
        public static readonly Color Fence = Hex("#F5F1E8");

        public static readonly Color Asphalt = Hex("#5D6680");
        public static readonly Color LaneYellow = Hex("#E9C04C");
        public static readonly Color Stripe = Hex("#F4F0E6");
        public static readonly Color Sidewalk = Hex("#ECE2CF");
        public static readonly Color SidewalkJoint = Hex("#D8CBB3");
        public static readonly Color Curb = Hex("#F3EBDC");
        public static readonly Color TactilePaving = Hex("#E8C254");
        public static readonly Color Grass = Hex("#8DB867");
        public static readonly Color Soil = Hex("#6E5442");

        public static readonly Color Leaf = Hex("#6DA947");
        public static readonly Color LeafLight = Hex("#86BE59");
        public static readonly Color LeafDark = Hex("#5A9440");
        public static readonly Color Trunk = Hex("#7A5538");
        public static readonly Color FlowerWhite = Hex("#FBF7EE");
        public static readonly Color FlowerPink = Hex("#EFA7A0");

        public static readonly Color Wood = Hex("#B08A68");
        public static readonly Color WoodDark = Hex("#8C6A4E");
        public static readonly Color FloorPlank = Hex("#C49E78");
        public static readonly Color FloorPlankLine = Hex("#A8835F");
        public static readonly Color Iron = Hex("#2B2E35");
        public static readonly Color LampGlow = Hex("#FFE9AE");
        public static readonly Color HydrantRed = Hex("#C9393B");
        public static readonly Color TruckBlue = Hex("#3F64B0");
        public static readonly Color Tire = Hex("#2A2A2E");
        public static readonly Color Chrome = Hex("#C9CDD3");
        public static readonly Color Cardboard = Hex("#C99B66");
        public static readonly Color StreetSignGreen = Hex("#2F6B4F");
        public static readonly Color Cloud = Hex("#FFFFFF");
    }
}
