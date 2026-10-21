using UnityEngine;
using P = A305.World.TownPalette;

namespace A305.World
{
    /// <summary>
    /// 거리 소품: 둥근 나무, 가로등, 소화전, 볼라드, 화분, 도로 표지판, 트럭, 울타리, 구름.
    /// 인형 키(약 1.2m)에 맞춘 크기다. 가는 기둥은 충돌체를 빼서 카메라가 걸리지 않게 했다.
    /// 대신 잎·가로등·표지판은 시야를 가리면 숨는다(<see cref="TownKit.SeeThrough"/>).
    /// </summary>
    public class TownProps
    {
        private readonly TownKit kit;

        public TownProps(TownKit kit)
        {
            this.kit = kit;
        }

        /// <summary>몽실한 나무: 줄기 위에 잎 덩어리 여러 개. size 1이 보도 나무(높이 약 2.6m).</summary>
        public void Tree(Transform parent, Vector3 position, float size, int seed, bool grate)
        {
            var random = new System.Random(seed);
            Transform tree = kit.Group(parent, "Tree", position, random.Next(0, 360));
            kit.Shape(tree, PrimitiveType.Cylinder, "Trunk", new Vector3(0f, 0.7f * size, 0f), new Vector3(0.2f, 0.7f, 0.2f) * size, P.Trunk, true);
            Color[] leaves = { P.Leaf, P.LeafLight, P.LeafDark };
            Transform crown = kit.Group(tree, "Crown", Vector3.zero);
            kit.Shape(crown, PrimitiveType.Sphere, "Crown", new Vector3(0f, 1.85f, 0f) * size, new Vector3(1.35f, 1.15f, 1.35f) * size, P.Leaf, false);
            for (int i = 0; i < 5; i++)
            {
                float angle = i * 72f + random.Next(-15, 15);
                Vector3 offset = Quaternion.Euler(0f, angle, 0f) * new Vector3(0.5f, 0f, 0f);
                offset.y = 1.6f + (float)random.NextDouble() * 0.6f;
                float puff = 0.7f + (float)random.NextDouble() * 0.25f;
                kit.Shape(crown, PrimitiveType.Sphere, "Puff", offset * size, Vector3.one * puff * size, leaves[i % leaves.Length], false);
            }

            // 거리 안 나무만 (멀리 있는 배경 나무는 카메라가 닿지 않는다)
            if (grate && Mathf.Abs(position.x) < 22f)
            {
                kit.SeeThrough(crown);
            }

            if (grate)
            {
                kit.Box(tree, "Grate", new Vector3(0f, 0.085f, 0f), new Vector3(0.8f, 0.01f, 0.8f), P.Soil, false);
                kit.Box(tree, "GrateEdge", new Vector3(0f, 0.08f, 0f), new Vector3(0.9f, 0.01f, 0.9f), P.Iron, false);
            }
        }

        /// <summary>검은 가로등. 위에 따뜻한 빛 등.</summary>
        public void StreetLamp(Transform parent, Vector3 position)
        {
            Transform lamp = kit.Group(parent, "StreetLamp", position);
            kit.Shape(lamp, PrimitiveType.Cylinder, "Base", new Vector3(0f, 0.15f, 0f), new Vector3(0.22f, 0.15f, 0.22f), P.Iron, true);
            kit.Shape(lamp, PrimitiveType.Cylinder, "Pole", new Vector3(0f, 1.25f, 0f), new Vector3(0.08f, 1.1f, 0.08f), P.Iron, false);
            kit.Shape(lamp, PrimitiveType.Cylinder, "Collar", new Vector3(0f, 2.36f, 0f), new Vector3(0.16f, 0.03f, 0.16f), P.Iron, false);
            kit.Shape(lamp, PrimitiveType.Sphere, "Glow", new Vector3(0f, 2.55f, 0f), new Vector3(0.26f, 0.3f, 0.26f), P.LampGlow, false);
            kit.Shape(lamp, PrimitiveType.Cylinder, "Cap", new Vector3(0f, 2.73f, 0f), new Vector3(0.32f, 0.04f, 0.32f), P.Iron, false);
            kit.Shape(lamp, PrimitiveType.Sphere, "Finial", new Vector3(0f, 2.8f, 0f), new Vector3(0.08f, 0.1f, 0.08f), P.Iron, false);
            kit.SeeThrough(lamp);
        }

        /// <summary>벽에 붙은 갓 등(간판 위). 앞은 부모의 -Z.</summary>
        public void WallLamp(Transform parent, Vector3 position)
        {
            Transform lamp = kit.Group(parent, "WallLamp", position);
            kit.Box(lamp, "Plate", new Vector3(0f, 0f, -0.02f), new Vector3(0.08f, 0.14f, 0.04f), P.Iron, false);
            kit.Box(lamp, "Arm", new Vector3(0f, 0.04f, -0.14f), new Vector3(0.03f, 0.03f, 0.24f), P.Iron, false);
            kit.Shape(lamp, PrimitiveType.Sphere, "Shade", new Vector3(0f, -0.01f, -0.27f), new Vector3(0.2f, 0.12f, 0.2f), P.Iron, false);
            kit.Shape(lamp, PrimitiveType.Sphere, "Bulb", new Vector3(0f, -0.06f, -0.27f), new Vector3(0.1f, 0.08f, 0.1f), P.LampGlow, false);
        }

        public void Hydrant(Transform parent, Vector3 position)
        {
            Transform hydrant = kit.Group(parent, "Hydrant", position);
            kit.Shape(hydrant, PrimitiveType.Cylinder, "Foot", new Vector3(0f, 0.04f, 0f), new Vector3(0.3f, 0.04f, 0.3f), P.HydrantRed, true);
            kit.Shape(hydrant, PrimitiveType.Cylinder, "Body", new Vector3(0f, 0.26f, 0f), new Vector3(0.22f, 0.2f, 0.22f), P.HydrantRed, false);
            kit.Shape(hydrant, PrimitiveType.Cylinder, "Ring", new Vector3(0f, 0.46f, 0f), new Vector3(0.27f, 0.025f, 0.27f), P.HydrantRed, false);
            kit.Shape(hydrant, PrimitiveType.Sphere, "Dome", new Vector3(0f, 0.5f, 0f), new Vector3(0.22f, 0.18f, 0.22f), P.HydrantRed, false);
            kit.Shape(hydrant, PrimitiveType.Cylinder, "Nut", new Vector3(0f, 0.6f, 0f), new Vector3(0.06f, 0.03f, 0.06f), P.HydrantRed, false);
            foreach (float side in new[] { -1f, 1f })
            {
                kit.Shape(hydrant, PrimitiveType.Cylinder, "Nozzle", new Vector3(side * 0.13f, 0.32f, 0f), new Vector3(0.09f, 0.05f, 0.09f), P.HydrantRed, false, new Vector3(0f, 0f, 90f));
            }
        }

        public void Bollard(Transform parent, Vector3 position)
        {
            Transform bollard = kit.Group(parent, "Bollard", position);
            kit.Shape(bollard, PrimitiveType.Cylinder, "Post", new Vector3(0f, 0.22f, 0f), new Vector3(0.12f, 0.22f, 0.12f), P.Iron, true);
            kit.Shape(bollard, PrimitiveType.Sphere, "Top", new Vector3(0f, 0.46f, 0f), new Vector3(0.13f, 0.1f, 0.13f), P.Iron, false);
            kit.Shape(bollard, PrimitiveType.Cylinder, "Band", new Vector3(0f, 0.36f, 0f), new Vector3(0.14f, 0.02f, 0.14f), P.Gold, false);
        }

        /// <summary>네모 화분에 동그란 덤불과 꽃.</summary>
        public void Planter(Transform parent, Vector3 position, float width, Color pot, Color flower, int seed)
        {
            var random = new System.Random(seed);
            Transform planter = kit.Group(parent, "Planter", position);
            kit.Box(planter, "Pot", new Vector3(0f, 0.17f, 0f), new Vector3(width, 0.34f, 0.42f), pot, true);
            kit.Box(planter, "Rim", new Vector3(0f, 0.35f, 0f), new Vector3(width + 0.06f, 0.04f, 0.48f), pot * 0.92f, false);
            int bushes = Mathf.Max(1, Mathf.RoundToInt(width / 0.42f));
            for (int i = 0; i < bushes; i++)
            {
                float x = (i - (bushes - 1) / 2f) * (width / bushes);
                kit.Shape(planter, PrimitiveType.Sphere, "Bush", new Vector3(x, 0.48f, 0f), new Vector3(0.44f, 0.36f, 0.42f), i % 2 == 0 ? P.Leaf : P.LeafDark, false);
                for (int f = 0; f < 3; f++)
                {
                    var dot = new Vector3(x + ((float)random.NextDouble() - 0.5f) * 0.3f, 0.6f + (float)random.NextDouble() * 0.06f, -0.08f - (float)random.NextDouble() * 0.1f);
                    kit.Shape(planter, PrimitiveType.Sphere, "Flower", dot, Vector3.one * 0.07f, flower, false);
                }
            }
        }

        /// <summary>창 아래 꽃 상자. 앞은 부모의 -Z.</summary>
        public void FlowerBox(Transform parent, Vector3 position, float width, int seed)
        {
            var random = new System.Random(seed);
            Transform box = kit.Group(parent, "FlowerBox", position);
            kit.Box(box, "Box", new Vector3(0f, 0f, -0.1f), new Vector3(width, 0.14f, 0.2f), P.Fence, false);
            int bushes = Mathf.Max(2, Mathf.RoundToInt(width / 0.3f));
            for (int i = 0; i < bushes; i++)
            {
                float x = (i - (bushes - 1) / 2f) * (width / bushes);
                kit.Shape(box, PrimitiveType.Sphere, "Bush", new Vector3(x, 0.1f, -0.11f), new Vector3(0.3f, 0.2f, 0.22f), P.Leaf, false);
                kit.Shape(box, PrimitiveType.Sphere, "Flower", new Vector3(x + ((float)random.NextDouble() - 0.5f) * 0.12f, 0.18f, -0.2f), Vector3.one * 0.07f, P.FlowerWhite, false);
            }
        }

        /// <summary>교차로 표지판 두 장(앞뒤 글자).</summary>
        public void StreetNameSign(Transform parent, Vector3 position, string alongStreet, string crossStreet)
        {
            Transform sign = kit.Group(parent, "StreetNameSign", position);
            kit.Shape(sign, PrimitiveType.Cylinder, "Pole", new Vector3(0f, 1.15f, 0f), new Vector3(0.06f, 1.15f, 0.06f), P.Iron, false);
            kit.Shape(sign, PrimitiveType.Cylinder, "Base", new Vector3(0f, 0.06f, 0f), new Vector3(0.14f, 0.06f, 0.14f), P.Iron, true);
            Blade(sign, alongStreet, 2.25f, 0f);
            Blade(sign, crossStreet, 2.0f, 90f);
            kit.SeeThrough(sign);
        }

        private void Blade(Transform sign, string text, float height, float yawDegrees)
        {
            Transform blade = kit.Group(sign, $"Blade_{text}", new Vector3(0f, height, 0f), yawDegrees);
            kit.Box(blade, "Plate", Vector3.zero, new Vector3(0.95f, 0.2f, 0.03f), P.StreetSignGreen, false);
            kit.Sign(blade, text, new Vector3(0f, 0f, -0.02f), 0.13f, P.SignText);
            kit.Sign(blade, text, new Vector3(0f, 0f, 0.02f), 0.13f, P.SignText, new Vector3(0f, 180f, 0f));
        }

        /// <summary>파란 픽업트럭(짐칸에 상자). 앞은 부모의 +X.</summary>
        public void PickupTruck(Transform parent, Vector3 position, float yawDegrees)
        {
            Transform truck = kit.Group(parent, "PickupTruck", position, yawDegrees);
            kit.Box(truck, "Chassis", new Vector3(0f, 0.55f, 0f), new Vector3(2.7f, 0.4f, 1.1f), P.TruckBlue);
            kit.Box(truck, "Hood", new Vector3(0.95f, 0.78f, 0f), new Vector3(0.8f, 0.1f, 1.08f), P.TruckBlue, false);
            kit.Box(truck, "Cab", new Vector3(0.25f, 1.0f, 0f), new Vector3(0.75f, 0.52f, 1.06f), P.TruckBlue);
            kit.Box(truck, "Roof", new Vector3(0.25f, 1.28f, 0f), new Vector3(0.8f, 0.05f, 1.1f), P.TruckBlue, false);
            kit.Box(truck, "Windshield", new Vector3(0.63f, 1.02f, 0f), new Vector3(0.02f, 0.38f, 0.94f), P.GlassDay, false);
            foreach (float side in new[] { -1f, 1f })
            {
                kit.Box(truck, "SideWindow", new Vector3(0.25f, 1.04f, side * 0.535f), new Vector3(0.56f, 0.3f, 0.02f), P.GlassDay, false);
                kit.Box(truck, "BedWall", new Vector3(-0.75f, 0.9f, side * 0.53f), new Vector3(1.15f, 0.3f, 0.06f), P.TruckBlue, false);
                foreach (float x in new[] { -0.85f, 0.85f })
                {
                    kit.Shape(truck, PrimitiveType.Cylinder, "Tire", new Vector3(x, 0.3f, side * 0.55f), new Vector3(0.6f, 0.1f, 0.6f), P.Tire, false, new Vector3(90f, 0f, 0f));
                    kit.Shape(truck, PrimitiveType.Cylinder, "Hub", new Vector3(x, 0.3f, side * 0.66f), new Vector3(0.3f, 0.02f, 0.3f), P.Chrome, false, new Vector3(90f, 0f, 0f));
                }

                kit.Shape(truck, PrimitiveType.Sphere, "Headlight", new Vector3(1.35f, 0.66f, side * 0.4f), new Vector3(0.06f, 0.14f, 0.18f), P.LampGlow, false);
                kit.Box(truck, "TailLight", new Vector3(-1.36f, 0.8f, side * 0.45f), new Vector3(0.03f, 0.14f, 0.12f), P.HydrantRed, false);
            }

            kit.Box(truck, "Tailgate", new Vector3(-1.32f, 0.9f, 0f), new Vector3(0.06f, 0.3f, 1.1f), P.TruckBlue, false);
            kit.Box(truck, "BumperFront", new Vector3(1.38f, 0.38f, 0f), new Vector3(0.08f, 0.12f, 1.2f), P.Chrome, false);
            kit.Box(truck, "BumperBack", new Vector3(-1.38f, 0.38f, 0f), new Vector3(0.08f, 0.12f, 1.2f), P.Chrome, false);
            kit.Box(truck, "CrateA", new Vector3(-0.95f, 0.93f, 0.22f), new Vector3(0.45f, 0.36f, 0.42f), P.Cardboard, false);
            kit.Box(truck, "CrateB", new Vector3(-0.45f, 0.89f, -0.2f), new Vector3(0.4f, 0.28f, 0.44f), P.Cardboard * 0.94f, false);
        }

        /// <summary>흰 울타리. from → to 방향(로컬 X)으로 기둥과 가로대 두 줄.</summary>
        public void PicketFence(Transform parent, Vector3 from, Vector3 to)
        {
            Vector3 along = to - from;
            float length = along.magnitude;
            Transform fence = kit.Group(parent, "PicketFence", from, Mathf.Atan2(-along.z, along.x) * Mathf.Rad2Deg);
            kit.Box(fence, "Collider", new Vector3(length / 2f, 0.3f, 0f), new Vector3(length, 0.6f, 0.08f), P.Fence).GetComponent<Renderer>().enabled = false;
            foreach (float y in new[] { 0.22f, 0.46f })
            {
                kit.Box(fence, "Rail", new Vector3(length / 2f, y, 0.03f), new Vector3(length, 0.05f, 0.03f), P.Fence, false);
            }

            int pickets = Mathf.Max(2, Mathf.RoundToInt(length / 0.2f));
            for (int i = 0; i <= pickets; i++)
            {
                float x = length * i / pickets;
                kit.Box(fence, "Picket", new Vector3(x, 0.32f, 0f), new Vector3(0.08f, 0.64f, 0.03f), P.Fence, false);
                kit.Box(fence, "PicketTip", new Vector3(x, 0.66f, 0f), new Vector3(0.056f, 0.056f, 0.03f), P.Fence, false).transform.localRotation = Quaternion.Euler(0f, 0f, 45f);
            }
        }

        /// <summary>몽실한 구름(높이 떠 있음).</summary>
        public void Cloud(Transform parent, Vector3 position, float size, int seed)
        {
            var random = new System.Random(seed);
            Transform cloud = kit.Group(parent, "Cloud", position);
            for (int i = 0; i < 5; i++)
            {
                float x = (i - 2f) * 1.3f * size;
                float puff = (i == 2 ? 2.6f : 1.6f + (float)random.NextDouble() * 0.7f) * size;
                kit.Shape(cloud, PrimitiveType.Sphere, "Puff", new Vector3(x, puff * 0.25f, (float)random.NextDouble() * size), new Vector3(puff, puff * 0.8f, puff), P.Cloud, false);
            }
        }
    }
}
