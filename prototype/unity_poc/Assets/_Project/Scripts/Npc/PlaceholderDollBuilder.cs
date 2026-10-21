using System.Collections.Generic;
using UnityEngine;

namespace A305.Npc
{
    /// <summary>
    /// Unity 기본 도형으로 약 3등신 임시 인형을 만든다. 발바닥이 원점, 앞(얼굴)이 -Z 방향이다.
    /// 머리 높이 0.4에 키 약 1.2라 머리:키가 1:3이다 (사용자 요청으로 2.5등신에서 늘림, 2026-10-21).
    /// </summary>
    public static class PlaceholderDollBuilder
    {
        public const float HeightMeters = 1.2f;
        public const float HeadCenterMeters = 1.0f;

        private static readonly Color EyeColor = PlaceholderDollLooks.Hex("#3A2A22");
        private static readonly Color BlushColor = PlaceholderDollLooks.Hex("#E8A08E");
        private static readonly Color FreckleColor = PlaceholderDollLooks.Hex("#C4876A");
        private static readonly Color GlassesColor = PlaceholderDollLooks.Hex("#B07A55");
        private static readonly Dictionary<Color, Material> materials = new Dictionary<Color, Material>();

        private static Material baseMaterial;

        /// <param name="matteBaseMaterial">
        /// 씬이 참조하는 URP Lit 재질. 런타임에 Shader.Find나 기본 도형 재질을 쓰면 WebGL 빌드에서 쉐이더가 빠져 분홍색이 된다.
        /// </param>
        public static GameObject Build(PlaceholderDollLook look, Material matteBaseMaterial)
        {
            baseMaterial = matteBaseMaterial;
            var root = new GameObject($"Doll_{look.DisplayName}");
            root.transform.localScale = Vector3.one * look.HeightScale;
            var collider = root.AddComponent<CapsuleCollider>();
            collider.center = new Vector3(0f, HeightMeters / 2f, 0f);
            collider.height = HeightMeters;
            collider.radius = 0.25f;

            Transform parent = root.transform;
            float w = look.WidthScale;

            foreach (float side in new[] { -1f, 1f })
            {
                Part(parent, PrimitiveType.Sphere, new Vector3(side * 0.085f * w, 0.045f, -0.02f), new Vector3(0.15f, 0.09f, 0.22f), look.Shoes);
                Part(parent, PrimitiveType.Capsule, new Vector3(side * 0.08f * w, 0.28f, 0f), new Vector3(0.16f * w, 0.21f, 0.16f), look.Bottom);
                Part(parent, PrimitiveType.Cylinder, new Vector3(side * 0.08f * w, 0.11f, 0f), new Vector3(0.18f * w, 0.03f, 0.18f), look.Bottom * 0.94f);
                Part(parent, PrimitiveType.Capsule, new Vector3(side * 0.19f * w, 0.62f, 0f), new Vector3(0.1f, 0.17f, 0.1f), look.Sleeves, side * 10f);
                Part(parent, PrimitiveType.Sphere, new Vector3(side * 0.215f * w, 0.45f, 0f), Vector3.one * 0.085f, look.Skin);
            }

            Part(parent, PrimitiveType.Capsule, new Vector3(0f, 0.63f, 0f), new Vector3(0.32f * w, 0.19f, 0.24f), look.Top);
            AddOuterWear(parent, look, w);
            if (look.Collar)
            {
                foreach (float side in new[] { -1f, 1f })
                {
                    Part(parent, PrimitiveType.Sphere, new Vector3(side * 0.06f, 0.8f, -0.1f), new Vector3(0.12f, 0.04f, 0.09f), PlaceholderDollLooks.Cream, side * -20f);
                }
            }

            AddHead(parent, look);
            AddHair(parent, look);

            return root;
        }

        private static void AddOuterWear(Transform parent, PlaceholderDollLook look, float w)
        {
            switch (look.OuterWear)
            {
                case DollOuterWear.Apron:
                    Part(parent, PrimitiveType.Cube, new Vector3(0f, 0.53f, -0.125f), new Vector3(0.27f * w, 0.42f, 0.02f), look.OuterWearColor);
                    Part(parent, PrimitiveType.Cube, new Vector3(0f, 0.44f, -0.137f), new Vector3(0.15f * w, 0.09f, 0.01f), look.OuterWearColor * 0.92f);
                    break;
                case DollOuterWear.Jacket:
                    // 앞이 열린 재킷: 몸통보다 조금 큰 겉옷 + 가운데로 보이는 안쪽 상의
                    Part(parent, PrimitiveType.Capsule, new Vector3(0f, 0.62f, 0.005f), new Vector3(0.35f * w, 0.2f, 0.27f), look.OuterWearColor);
                    Part(parent, PrimitiveType.Cube, new Vector3(0f, 0.66f, -0.135f), new Vector3(0.07f, 0.3f, 0.02f), look.Top);
                    break;
            }
        }

        private static void AddHead(Transform parent, PlaceholderDollLook look)
        {
            const float y = HeadCenterMeters;
            Part(parent, PrimitiveType.Sphere, new Vector3(0f, y, 0f), new Vector3(0.42f, 0.4f, 0.4f), look.Skin);

            foreach (float side in new[] { -1f, 1f })
            {
                Part(parent, PrimitiveType.Sphere, new Vector3(side * 0.205f, y - 0.01f, 0.01f), Vector3.one * 0.07f, look.Skin);
                Part(parent, PrimitiveType.Sphere, new Vector3(side * 0.075f, y - 0.01f, -0.185f), new Vector3(0.055f, 0.07f, 0.03f), EyeColor);
                Part(parent, PrimitiveType.Sphere, new Vector3(side * 0.075f + 0.012f, y + 0.006f, -0.199f), Vector3.one * 0.018f, Color.white);
                Part(parent, PrimitiveType.Sphere, new Vector3(side * 0.12f, y - 0.05f, -0.158f), new Vector3(0.06f, 0.035f, 0.02f), BlushColor);

                if (look.Freckles)
                {
                    for (int i = 0; i < 3; i++)
                    {
                        var offset = new Vector3(side * (0.095f + i * 0.018f), y - 0.03f - (i % 2) * 0.012f, -0.172f + i * 0.004f);
                        Part(parent, PrimitiveType.Sphere, offset, Vector3.one * 0.011f, FreckleColor);
                    }
                }

                if (look.Glasses)
                {
                    // 눈 뒤에 얇은 원판을 대어 안경테처럼 보이게 한다 (눈은 원판보다 앞으로 나와 보인다)
                    Part(parent, PrimitiveType.Cylinder, new Vector3(side * 0.075f, y - 0.01f, -0.187f), new Vector3(0.088f, 0.003f, 0.088f), GlassesColor, 0f, 90f);
                }
            }

            if (look.Glasses)
            {
                Part(parent, PrimitiveType.Cube, new Vector3(0f, y, -0.196f), new Vector3(0.05f, 0.008f, 0.008f), GlassesColor);
            }

            Part(parent, PrimitiveType.Sphere, new Vector3(0f, y - 0.07f, -0.188f), new Vector3(0.045f, 0.012f, 0.012f), EyeColor);
        }

        // 머리카락은 얼굴 앞(z < -0.17)을 덮지 않게 뒤로 물린 구들로 만든다.
        private static void AddHair(Transform parent, PlaceholderDollLook look)
        {
            const float y = HeadCenterMeters;
            Color hair = look.Hair;
            switch (look.HairStyle)
            {
                case DollHairStyle.Wavy:
                    Part(parent, PrimitiveType.Sphere, new Vector3(0f, y + 0.07f, 0.035f), new Vector3(0.46f, 0.36f, 0.44f), hair);
                    Part(parent, PrimitiveType.Sphere, new Vector3(0.06f, y + 0.14f, -0.11f), new Vector3(0.3f, 0.11f, 0.16f), hair, -12f);
                    Part(parent, PrimitiveType.Sphere, new Vector3(-0.1f, y + 0.12f, -0.1f), new Vector3(0.18f, 0.09f, 0.14f), hair, 15f);
                    Sides(parent, hair, y - 0.01f, new Vector3(0.13f, 0.2f, 0.26f));
                    break;
                case DollHairStyle.Bob:
                    Part(parent, PrimitiveType.Sphere, new Vector3(0f, y + 0.07f, 0.04f), new Vector3(0.46f, 0.34f, 0.42f), hair);
                    Part(parent, PrimitiveType.Sphere, new Vector3(-0.04f, y + 0.13f, -0.12f), new Vector3(0.32f, 0.1f, 0.12f), hair, 8f);
                    Sides(parent, hair, y - 0.07f, new Vector3(0.16f, 0.28f, 0.3f));
                    break;
                case DollHairStyle.Long:
                    Part(parent, PrimitiveType.Sphere, new Vector3(0f, y + 0.07f, 0.04f), new Vector3(0.46f, 0.34f, 0.43f), hair);
                    Part(parent, PrimitiveType.Sphere, new Vector3(0.05f, y + 0.13f, -0.12f), new Vector3(0.3f, 0.1f, 0.12f), hair, -8f);
                    Sides(parent, hair, y - 0.12f, new Vector3(0.15f, 0.36f, 0.3f));
                    Part(parent, PrimitiveType.Sphere, new Vector3(0f, y - 0.1f, 0.13f), new Vector3(0.42f, 0.4f, 0.2f), hair);
                    break;
                case DollHairStyle.Curly:
                    Part(parent, PrimitiveType.Sphere, new Vector3(0f, y + 0.09f, 0.04f), new Vector3(0.43f, 0.3f, 0.4f), hair);
                    for (int i = 0; i < 9; i++)
                    {
                        float angle = i * Mathf.PI * 2f / 9f;
                        var offset = new Vector3(Mathf.Cos(angle) * 0.15f, y + 0.18f, 0.03f + Mathf.Sin(angle) * 0.13f);
                        Part(parent, PrimitiveType.Sphere, offset, Vector3.one * 0.12f, hair);
                    }

                    break;
                case DollHairStyle.Ponytail:
                    Part(parent, PrimitiveType.Sphere, new Vector3(0f, y + 0.07f, 0.04f), new Vector3(0.46f, 0.34f, 0.43f), hair);
                    Part(parent, PrimitiveType.Sphere, new Vector3(-0.05f, y + 0.13f, -0.12f), new Vector3(0.3f, 0.1f, 0.12f), hair, 10f);
                    Sides(parent, hair, y - 0.05f, new Vector3(0.15f, 0.28f, 0.3f));
                    Part(parent, PrimitiveType.Sphere, new Vector3(0.06f, y - 0.2f, 0.2f), new Vector3(0.17f, 0.32f, 0.17f), hair, -15f);
                    break;
                case DollHairStyle.Soft:
                    Part(parent, PrimitiveType.Sphere, new Vector3(0f, y + 0.08f, 0.04f), new Vector3(0.47f, 0.34f, 0.44f), hair);
                    Part(parent, PrimitiveType.Sphere, new Vector3(0.05f, y + 0.14f, -0.11f), new Vector3(0.3f, 0.1f, 0.14f), hair, -10f);
                    Sides(parent, hair, y, new Vector3(0.16f, 0.22f, 0.27f));
                    break;
            }
        }

        private static void Sides(Transform parent, Color hair, float y, Vector3 scale)
        {
            foreach (float side in new[] { -1f, 1f })
            {
                Part(parent, PrimitiveType.Sphere, new Vector3(side * 0.18f, y, 0.04f), scale, hair);
            }
        }

        private static void Part(
            Transform parent,
            PrimitiveType shape,
            Vector3 position,
            Vector3 scale,
            Color color,
            float rollDegrees = 0f,
            float pitchDegrees = 0f
        )
        {
            GameObject part = GameObject.CreatePrimitive(shape);
            Object.Destroy(part.GetComponent<Collider>());
            part.transform.SetParent(parent, false);
            part.transform.localPosition = position;
            part.transform.localRotation = Quaternion.Euler(pitchDegrees, 0f, rollDegrees);
            part.transform.localScale = scale;
            part.GetComponent<Renderer>().sharedMaterial = MatteMaterial(color, baseMaterial);
        }

        // 같은 색은 재질 하나를 같이 쓴다.
        public static Material MatteMaterial(Color color, Material matteBaseMaterial)
        {
            if (materials.TryGetValue(color, out Material material))
            {
                return material;
            }

            material = new Material(matteBaseMaterial) { color = color };
            material.SetColor("_BaseColor", color);
            material.SetFloat("_Smoothness", 0f);
            material.SetFloat("_Metallic", 0f);
            materials[color] = material;
            return material;
        }
    }
}
