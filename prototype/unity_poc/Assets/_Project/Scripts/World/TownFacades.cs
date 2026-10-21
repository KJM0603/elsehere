using UnityEngine;
using P = A305.World.TownPalette;

namespace A305.World
{
    /// <summary>
    /// 건물 몸통과 앞면 장식(처마 돌림띠, 창, 진열창, 문, 차양, 간판).
    /// 건물 그룹의 원점은 앞면 아래 가운데이고 앞은 -Z, 몸은 +Z 쪽으로 깊이만큼 들어간다.
    /// 장식은 모두 앞면(z = 0)보다 앞(-Z)에 붙인다.
    /// </summary>
    public class TownFacades
    {
        private readonly TownKit kit;
        private readonly TownProps props;

        public TownFacades(TownKit kit, TownProps props)
        {
            this.kit = kit;
            this.props = props;
        }

        /// <summary>네모난 건물: 무늬 벽, 모서리 기둥, 위 돌림띠, 평지붕.</summary>
        public Transform Building(Transform parent, string name, Vector3 frontCenter, float yawDegrees, float width, float depth, float height, TownSurface wall)
        {
            Transform building = kit.Group(parent, name, frontCenter, yawDegrees);
            kit.SurfaceBox(building, "Body", new Vector3(0f, height / 2f, depth / 2f), new Vector3(width, height, depth), wall);
            kit.Box(building, "RoofTop", new Vector3(0f, height + 0.02f, depth / 2f), new Vector3(width - 0.3f, 0.04f, depth - 0.3f), P.RoofTop, false);
            Cornice(building, width, height);
            foreach (float side in new[] { -1f, 1f })
            {
                kit.Box(building, "Pilaster", new Vector3(side * (width / 2f - 0.1f), height / 2f, -0.03f), new Vector3(0.2f, height, 0.07f), P.Trim, false);
            }

            return building;
        }

        /// <summary>지붕 끝 크림색 돌림띠와 그 아래 그림자 띠.</summary>
        public void Cornice(Transform building, float width, float height)
        {
            kit.Box(building, "Cornice", new Vector3(0f, height - 0.1f, -0.08f), new Vector3(width + 0.2f, 0.22f, 0.24f), P.Trim, false);
            kit.Box(building, "CorniceShade", new Vector3(0f, height - 0.27f, -0.04f), new Vector3(width + 0.04f, 0.1f, 0.12f), P.TrimShade, false);
        }

        /// <summary>층 사이 가로 띠.</summary>
        public void Band(Transform building, float width, float y)
        {
            kit.Box(building, "Band", new Vector3(0f, y, -0.04f), new Vector3(width, 0.12f, 0.1f), P.Trim, false);
        }

        /// <summary>위층 창: 크림 틀·창턱·인방, 십자 창살. warm이면 불 켜진 노란 창.</summary>
        public void Window(Transform building, float x, float y, float width, float height, bool warm, bool simple = false)
        {
            kit.Box(building, "WindowFrame", new Vector3(x, y, -0.03f), new Vector3(width + 0.16f, height + 0.16f, 0.06f), P.Trim, false);
            kit.Box(building, "Glass", new Vector3(x, y, -0.065f), new Vector3(width, height, 0.02f), warm ? P.GlassWarm : P.GlassDay, false);
            if (simple)
            {
                return;
            }

            kit.Box(building, "MullionV", new Vector3(x, y, -0.08f), new Vector3(0.04f, height, 0.02f), P.Trim, false);
            kit.Box(building, "MullionH", new Vector3(x, y + height * 0.12f, -0.08f), new Vector3(width, 0.04f, 0.02f), P.Trim, false);
            kit.Box(building, "Sill", new Vector3(x, y - height / 2f - 0.11f, -0.09f), new Vector3(width + 0.3f, 0.07f, 0.2f), P.Trim, false);
            kit.Box(building, "Lintel", new Vector3(x, y + height / 2f + 0.13f, -0.05f), new Vector3(width + 0.32f, 0.11f, 0.11f), P.Trim, false);
        }

        /// <summary>같은 높이에 창을 고르게 늘어놓는다. 꽃 상자는 flowerSeed &gt;= 0일 때.</summary>
        public void WindowRow(Transform building, float facadeWidth, float y, int count, float width, float height, int warmEvery, int flowerSeed = -1)
        {
            float step = facadeWidth / count;
            for (int i = 0; i < count; i++)
            {
                float x = -facadeWidth / 2f + step * (i + 0.5f);
                Window(building, x, y, width, height, warmEvery > 0 && i % warmEvery == 0);
                if (flowerSeed >= 0)
                {
                    props.FlowerBox(building, new Vector3(x, y - height / 2f - 0.24f, -0.02f), width + 0.1f, flowerSeed + i);
                }
            }
        }

        /// <summary>1층 진열창: 짙은 틀, 따뜻한 유리, 세로 창살.</summary>
        public void Storefront(Transform building, float x, float bottom, float width, float height, Color frame)
        {
            float y = bottom + height / 2f;
            kit.Box(building, "ShopFrame", new Vector3(x, y, -0.03f), new Vector3(width + 0.14f, height + 0.14f, 0.06f), frame, false);
            kit.Box(building, "ShopGlass", new Vector3(x, y, -0.065f), new Vector3(width, height, 0.02f), P.GlassWarm, false);
            int panes = Mathf.Max(1, Mathf.RoundToInt(width / 0.8f));
            for (int i = 1; i < panes; i++)
            {
                kit.Box(building, "ShopMullion", new Vector3(x - width / 2f + width * i / panes, y, -0.08f), new Vector3(0.05f, height, 0.02f), frame, false);
            }

            kit.Box(building, "ShopSill", new Vector3(x, bottom - 0.12f, -0.08f), new Vector3(width + 0.24f, 0.24f, 0.16f), P.Trim, false);
        }

        /// <summary>닫힌 문(장식): 틀, 나무 문짝 둘, 위 유리, 계단 한 칸.</summary>
        public void Door(Transform building, float x, float width, float height, Color frame)
        {
            kit.Box(building, "DoorFrame", new Vector3(x, height / 2f + 0.04f, -0.03f), new Vector3(width + 0.16f, height + 0.08f, 0.06f), frame, false);
            foreach (float side in new[] { -1f, 1f })
            {
                float leafX = x + side * width / 4f;
                kit.Box(building, "DoorLeaf", new Vector3(leafX, height / 2f, -0.06f), new Vector3(width / 2f - 0.03f, height, 0.03f), P.DoorWood, false);
                kit.Box(building, "DoorGlass", new Vector3(leafX, height * 0.62f, -0.08f), new Vector3(width / 2f - 0.16f, height * 0.42f, 0.02f), P.GlassWarm, false);
            }

            kit.Box(building, "Step", new Vector3(x, 0.05f, -0.22f), new Vector3(width + 0.4f, 0.1f, 0.4f), P.Trim, false);
        }

        /// <summary>
        /// 비스듬한 천 차양: 줄무늬(색을 번갈아), 앞 끝 드림과 물결 장식. 글자는 경사면 위에.
        /// attachY 높이에서 벽에 붙고 slopeDegrees만큼 앞으로 내려온다. 충돌체 없음(카메라가 걸리지 않게).
        /// </summary>
        public void Awning(Transform building, float x, float width, float attachY, float slopeDegrees, float depth, Color[] stripes, float stripeWidth, string text, Color textColor)
        {
            Transform awning = kit.Group(building, "Awning", Vector3.zero);
            Transform pivot = kit.Group(awning, "Slope", new Vector3(x, attachY, -0.02f));
            pivot.localRotation = Quaternion.Euler(-slopeDegrees, 0f, 0f);
            int count = Mathf.Max(1, Mathf.RoundToInt(width / stripeWidth));
            float actualStripe = width / count;
            for (int i = 0; i < count; i++)
            {
                float stripeX = -width / 2f + actualStripe * (i + 0.5f);
                kit.Box(pivot, "Canvas", new Vector3(stripeX, 0f, -depth / 2f), new Vector3(actualStripe + 0.002f, 0.04f, depth), stripes[i % stripes.Length], false);
            }

            // 앞 끝 드림(세로)과 아래 물결: 부모 기준으로 놓아 세로를 유지한다
            Vector3 edge = new Vector3(x, attachY, -0.02f) + Quaternion.Euler(-slopeDegrees, 0f, 0f) * new Vector3(0f, 0f, -depth);
            for (int i = 0; i < count; i++)
            {
                float stripeX = x - width / 2f + actualStripe * (i + 0.5f);
                Color color = stripes[i % stripes.Length];
                kit.Box(awning, "Valance", new Vector3(stripeX, edge.y - 0.1f, edge.z), new Vector3(actualStripe + 0.002f, 0.2f, 0.03f), color, false);
                kit.Shape(awning, PrimitiveType.Sphere, "Scallop", new Vector3(stripeX, edge.y - 0.2f, edge.z), new Vector3(actualStripe * 0.95f, 0.12f, 0.03f), color, false);
            }

            if (!string.IsNullOrEmpty(text))
            {
                // 경사면 위에 눕혀 바깥쪽에서 읽히게, 글자 위쪽은 벽 쪽
                kit.Sign(pivot, text, new Vector3(0f, 0.03f, -depth * 0.52f), depth * 0.42f, textColor, new Vector3(90f, 0f, 0f));
            }

            kit.SeeThrough(awning);
        }

        /// <summary>반원통 차양(호텔 문 위). 반은 벽 속에 묻힌다. 앞에 글자.</summary>
        public void DomeAwning(Transform building, float x, float width, float y, float radius, Color color, string text)
        {
            kit.Shape(building, PrimitiveType.Cylinder, "DomeAwning", new Vector3(x, y, 0f), new Vector3(radius * 2f, width / 2f, radius * 2f), color, false, new Vector3(0f, 0f, 90f));
            kit.Box(building, "DomeTrim", new Vector3(x, y - 0.02f, -radius + 0.04f), new Vector3(width, 0.05f, 0.1f), P.Gold, false);
            kit.Sign(building, text, new Vector3(x, y + radius * 0.35f, -radius - 0.01f), radius * 0.62f, P.SignText);
        }

        /// <summary>세로 간판(글자를 한 줄에 하나씩). 남색 판에 금색 테두리.</summary>
        public void VerticalSign(Transform building, string text, float x, float y, float letterMeters)
        {
            float height = letterMeters * 0.95f * text.Length + 0.3f;
            float width = letterMeters + 0.3f;
            kit.Box(building, "BladeBorder", new Vector3(x, y, -0.06f), new Vector3(width + 0.08f, height + 0.08f, 0.1f), P.Gold, false);
            kit.Box(building, "Blade", new Vector3(x, y, -0.12f), new Vector3(width, height, 0.04f), P.Navy, false);
            kit.Sign(building, string.Join("\n", text.ToCharArray()), new Vector3(x, y, -0.15f), letterMeters * 1.1f, P.SignText);
        }

        /// <summary>앞면에 붙은 가로 간판.</summary>
        public void SignBand(Transform building, string text, float x, float y, float width, float height, Color background, Color textColor)
        {
            kit.Box(building, "SignBoard", new Vector3(x, y, -0.05f), new Vector3(width, height, 0.08f), background, false);
            kit.Sign(building, text, new Vector3(x, y, -0.1f), height * 0.62f, textColor);
        }

        /// <summary>
        /// 멀리 보이는 줄지은 건물(배경). 문·간판 없이 몸통·돌림띠·창 두세 줄만. 앞은 그룹의 -Z.
        /// </summary>
        public void BackdropRow(Transform parent, string name, float fromX, float toX, float frontZ, float yawDegrees, int seed)
        {
            var random = new System.Random(seed);
            Transform row = kit.Group(parent, name, Vector3.zero);
            float x = fromX;
            int index = 0;
            while (x < toX - 3f)
            {
                float width = Mathf.Min(4.5f + (float)random.NextDouble() * 2.5f, toX - x);
                float height = 4.2f + (float)random.NextDouble() * 2.8f;
                TownSurface wall = random.NextDouble() < 0.7 ? TownSurface.Brick : TownSurface.Sandstone;
                Transform building = Building(row, $"{name}{index}", new Vector3(x + width / 2f, 0f, frontZ), yawDegrees, width - 0.15f, 6f, height, wall);
                int floors = height > 5.8f ? 3 : 2;
                for (int floor = 0; floor < floors; floor++)
                {
                    float y = 1.3f + floor * 1.75f;
                    int count = Mathf.Max(2, Mathf.FloorToInt(width / 1.5f));
                    float step = (width - 0.6f) / count;
                    for (int i = 0; i < count; i++)
                    {
                        Window(building, -(width - 0.6f) / 2f + step * (i + 0.5f), y, 0.7f, 0.95f, random.NextDouble() < 0.3, true);
                    }
                }

                if (random.NextDouble() < 0.45)
                {
                    kit.Box(building, "Chimney", new Vector3(width * 0.25f, height + 0.4f, 3f), new Vector3(0.45f, 0.8f, 0.45f), P.BrickDeep, false);
                }

                x += width;
                index++;
            }
        }
    }
}
