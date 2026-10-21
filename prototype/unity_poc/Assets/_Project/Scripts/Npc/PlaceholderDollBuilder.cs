using System.Collections.Generic;
using UnityEngine;

namespace A305.Npc
{
    /// <summary>
    /// Unity 기본 도형으로 약 2.5등신 임시 인형을 만든다. 발바닥이 원점, 앞(얼굴)이 -Z 방향이다.
    /// 머리 지름 0.42에 키 약 1.07이라 머리:키가 시트와 비슷한 1:2.5다.
    /// </summary>
    public static class PlaceholderDollBuilder
    {
        private static readonly Color EyeColor = PlaceholderDollLooks.Hex("#3A2A22");
        private static readonly Color BlushColor = PlaceholderDollLooks.Hex("#E8A08E");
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
            collider.center = new Vector3(0f, 0.55f, 0f);
            collider.height = 1.1f;
            collider.radius = 0.25f;

            Transform parent = root.transform;
            float w = look.WidthScale;

            foreach (float side in new[] { -1f, 1f })
            {
                Part(parent, PrimitiveType.Sphere, new Vector3(side * 0.085f * w, 0.045f, -0.02f), new Vector3(0.15f, 0.09f, 0.22f), look.Shoes);
                Part(parent, PrimitiveType.Capsule, new Vector3(side * 0.075f * w, 0.22f, 0f), new Vector3(0.15f * w, 0.13f, 0.15f), look.Bottom);
                Part(parent, PrimitiveType.Capsule, new Vector3(side * 0.19f * w, 0.5f, 0f), new Vector3(0.1f, 0.13f, 0.1f), look.Sleeves, side * 12f);
                Part(parent, PrimitiveType.Sphere, new Vector3(side * 0.215f * w, 0.37f, 0f), Vector3.one * 0.085f, look.Skin);
            }

            Part(parent, PrimitiveType.Capsule, new Vector3(0f, 0.5f, 0f), new Vector3(0.32f * w, 0.18f, 0.24f), look.Top);
            AddOuterWear(parent, look, w);
            AddHead(parent, look);
            AddHair(parent, look);

            return root;
        }

        private static void AddOuterWear(Transform parent, PlaceholderDollLook look, float w)
        {
            switch (look.OuterWear)
            {
                case DollOuterWear.Apron:
                    Part(parent, PrimitiveType.Cube, new Vector3(0f, 0.4f, -0.125f), new Vector3(0.26f * w, 0.36f, 0.02f), look.OuterWearColor);
                    Part(parent, PrimitiveType.Cube, new Vector3(0f, 0.33f, -0.137f), new Vector3(0.14f * w, 0.08f, 0.01f), look.OuterWearColor * 0.92f);
                    break;
                case DollOuterWear.LongCardigan:
                    Part(parent, PrimitiveType.Capsule, new Vector3(0f, 0.42f, 0.005f), new Vector3(0.36f * w, 0.26f, 0.27f), look.OuterWearColor);
                    Part(parent, PrimitiveType.Cube, new Vector3(0f, 0.52f, -0.135f), new Vector3(0.08f, 0.26f, 0.02f), PlaceholderDollLooks.Cream);
                    break;
            }
        }

        private static void AddHead(Transform parent, PlaceholderDollLook look)
        {
            Part(parent, PrimitiveType.Sphere, new Vector3(0f, 0.86f, 0f), new Vector3(0.42f, 0.4f, 0.4f), look.Skin);

            foreach (float side in new[] { -1f, 1f })
            {
                Part(parent, PrimitiveType.Sphere, new Vector3(side * 0.205f, 0.85f, 0.01f), Vector3.one * 0.07f, look.Skin);
                Part(parent, PrimitiveType.Sphere, new Vector3(side * 0.075f, 0.85f, -0.185f), new Vector3(0.055f, 0.07f, 0.03f), EyeColor);
                Part(parent, PrimitiveType.Sphere, new Vector3(side * 0.075f + 0.012f, 0.866f, -0.199f), Vector3.one * 0.018f, Color.white);
                Part(parent, PrimitiveType.Sphere, new Vector3(side * 0.12f, 0.81f, -0.158f), new Vector3(0.06f, 0.035f, 0.02f), BlushColor);
            }

            Part(parent, PrimitiveType.Sphere, new Vector3(0f, 0.79f, -0.188f), new Vector3(0.045f, 0.012f, 0.012f), EyeColor);
        }

        // 머리카락은 얼굴 앞(z < -0.17)을 덮지 않게 뒤로 물린 구들로 만든다.
        private static void AddHair(Transform parent, PlaceholderDollLook look)
        {
            Color hair = look.Hair;
            switch (look.HairStyle)
            {
                case DollHairStyle.Swept:
                    Part(parent, PrimitiveType.Sphere, new Vector3(0f, 0.93f, 0.035f), new Vector3(0.45f, 0.36f, 0.43f), hair);
                    Part(parent, PrimitiveType.Sphere, new Vector3(0.07f, 1f, -0.11f), new Vector3(0.26f, 0.1f, 0.16f), hair, -12f);
                    Part(parent, PrimitiveType.Sphere, new Vector3(-0.17f, 0.84f, 0.04f), new Vector3(0.12f, 0.2f, 0.26f), hair);
                    break;
                case DollHairStyle.Bob:
                    Part(parent, PrimitiveType.Sphere, new Vector3(0f, 0.93f, 0.04f), new Vector3(0.46f, 0.34f, 0.42f), hair);
                    Part(parent, PrimitiveType.Sphere, new Vector3(-0.04f, 0.99f, -0.12f), new Vector3(0.32f, 0.1f, 0.12f), hair, 8f);
                    foreach (float side in new[] { -1f, 1f })
                    {
                        Part(parent, PrimitiveType.Sphere, new Vector3(side * 0.18f, 0.79f, 0.03f), new Vector3(0.16f, 0.28f, 0.3f), hair);
                    }

                    break;
                case DollHairStyle.Curly:
                    Part(parent, PrimitiveType.Sphere, new Vector3(0f, 0.95f, 0.04f), new Vector3(0.43f, 0.3f, 0.4f), hair);
                    for (int i = 0; i < 9; i++)
                    {
                        float angle = i * Mathf.PI * 2f / 9f;
                        var offset = new Vector3(Mathf.Cos(angle) * 0.15f, 1.04f, 0.03f + Mathf.Sin(angle) * 0.13f);
                        Part(parent, PrimitiveType.Sphere, offset, Vector3.one * 0.12f, hair);
                    }

                    break;
                case DollHairStyle.Soft:
                    Part(parent, PrimitiveType.Sphere, new Vector3(0f, 0.94f, 0.04f), new Vector3(0.47f, 0.34f, 0.44f), hair);
                    Part(parent, PrimitiveType.Sphere, new Vector3(0.05f, 1f, -0.11f), new Vector3(0.3f, 0.1f, 0.14f), hair, -10f);
                    foreach (float side in new[] { -1f, 1f })
                    {
                        Part(parent, PrimitiveType.Sphere, new Vector3(side * 0.18f, 0.86f, 0.05f), new Vector3(0.16f, 0.22f, 0.27f), hair);
                    }

                    break;
            }
        }

        private static void Part(Transform parent, PrimitiveType shape, Vector3 position, Vector3 scale, Color color, float rollDegrees = 0f)
        {
            GameObject part = GameObject.CreatePrimitive(shape);
            Object.Destroy(part.GetComponent<Collider>());
            part.transform.SetParent(parent, false);
            part.transform.localPosition = position;
            part.transform.localRotation = Quaternion.Euler(0f, 0f, rollDegrees);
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
