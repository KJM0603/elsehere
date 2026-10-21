using System.Collections.Generic;
using A305.Npc;
using UnityEngine;

namespace A305.World
{
    /// <summary>
    /// 기본 도형으로 만든 거리 하나와 들어갈 수 있는 카페 하나. 인형(키 약 1.07) 기준 크기다.
    /// 중심 도로는 x축을 따라 z = 0에 있고, 카페는 북쪽(z &gt; 4) 가운데, 문은 남쪽 벽에 있다.
    /// 지붕은 두지 않는다. 3인칭 카메라가 실내에서도 위에서 내려다볼 수 있게 하기 위함이다.
    /// </summary>
    public class GreyboxTown
    {
        private const float WallHeight = 2.6f;
        private const float WallThickness = 0.2f;
        private const float DoorWidth = 1.4f;
        private const float DoorHeight = 1.8f;

        private static readonly Color Road = PlaceholderDollLooks.Hex("#A7A69D");
        private static readonly Color Sidewalk = PlaceholderDollLooks.Hex("#E6DECF");
        private static readonly Color Grass = PlaceholderDollLooks.Hex("#B9C2A6");
        private static readonly Color CafeWall = PlaceholderDollLooks.Hex("#EFE8DA");
        private static readonly Color CafeTrim = PlaceholderDollLooks.Hex("#9DAA8F");
        private static readonly Color CafeFloor = PlaceholderDollLooks.Hex("#C9B8A6");
        private static readonly Color Wood = PlaceholderDollLooks.Hex("#A98E78");
        private static readonly Color[] BuildingColors =
        {
            PlaceholderDollLooks.Hex("#D8C3B1"),
            PlaceholderDollLooks.Hex("#C9B6AE"),
            PlaceholderDollLooks.Hex("#B8C1AE"),
            PlaceholderDollLooks.Hex("#D9D2C2"),
        };

        private readonly Material matteBaseMaterial;
        private readonly Font signFont;
        private Transform root;

        public GreyboxTown(Material matteBaseMaterial, Font signFont)
        {
            this.matteBaseMaterial = matteBaseMaterial;
            this.signFont = signFont;
        }

        public Vector3 PlayerSpawn { get; } = new Vector3(9f, 0f, -3f);
        public Vector3 BaristaSpot { get; } = new Vector3(1f, 0f, 10.3f);
        public Vector3 PedestrianSpot { get; } = new Vector3(-5f, 0f, -3.1f);
        public Vector3 CafeGuestSpot { get; } = new Vector3(3.6f, 0f, 6.4f);
        public Vector3 SidewalkNeighborSpot { get; } = new Vector3(3.8f, 0f, 2.9f);
        public Vector3 BenchNeighborSpot { get; } = new Vector3(-9.3f, 0f, -3.2f);

        /// <summary>
        /// 걸어가기 경로: 카페 안팎이 다르면 문 바깥·안쪽 지점을 거친다. 그 밖에는 곧장 간다(건물 블록을 돌아가지는 않음).
        /// </summary>
        public List<Vector3> PathTo(Vector3 from, Vector3 to)
        {
            var path = new List<Vector3>();
            bool fromInside = IsInsideCafe(from);
            if (fromInside != IsInsideCafe(to))
            {
                path.Add(fromInside ? CafeDoorInside : CafeDoorOutside);
                path.Add(fromInside ? CafeDoorOutside : CafeDoorInside);
            }

            path.Add(to);
            return path;
        }

        private static Vector3 CafeDoorOutside => new Vector3(1f, 0f, 3.3f);
        private static Vector3 CafeDoorInside => new Vector3(1f, 0f, 5.1f);

        private static bool IsInsideCafe(Vector3 position)
        {
            return position.x > -3f && position.x < 5f && position.z > 4.2f && position.z < 11.2f;
        }

        public void Build()
        {
            root = new GameObject("Environment").transform;

            Box("Ground", new Vector3(0f, -0.05f, 0f), new Vector3(44f, 0.1f, 34f), Grass);
            Box("Road", new Vector3(0f, 0.005f, 0f), new Vector3(44f, 0.01f, 4f), Road);
            Box("SidewalkNorth", new Vector3(0f, 0.04f, 3f), new Vector3(44f, 0.08f, 2f), Sidewalk);
            Box("SidewalkSouth", new Vector3(0f, 0.04f, -3f), new Vector3(44f, 0.08f, 2f), Sidewalk);

            BuildCafe();
            BuildBlocks();
            BuildStreetProps();
            BuildBounds();
        }

        private void BuildCafe()
        {
            // 바깥 크기 x -3 ~ 5, z 4.2 ~ 11.2. 문은 남쪽 벽 x 0.3 ~ 1.7
            const float left = -3f;
            const float right = 5f;
            const float front = 4.2f;
            const float back = 11.2f;
            float doorLeft = 1f - DoorWidth / 2f;
            float doorRight = 1f + DoorWidth / 2f;
            float midZ = (front + back) / 2f;

            Box("CafeFloor", new Vector3(1f, 0.02f, midZ), new Vector3(right - left, 0.04f, back - front), CafeFloor);
            Box("CafeWallBack", new Vector3(1f, WallHeight / 2f, back), new Vector3(right - left, WallHeight, WallThickness), CafeWall);
            Box("CafeWallLeft", new Vector3(left, WallHeight / 2f, midZ), new Vector3(WallThickness, WallHeight, back - front), CafeWall);
            Box("CafeWallRight", new Vector3(right, WallHeight / 2f, midZ), new Vector3(WallThickness, WallHeight, back - front), CafeWall);
            Box("CafeWallFrontLeft", new Vector3((left + doorLeft) / 2f, WallHeight / 2f, front), new Vector3(doorLeft - left, WallHeight, WallThickness), CafeWall);
            Box("CafeWallFrontRight", new Vector3((doorRight + right) / 2f, WallHeight / 2f, front), new Vector3(right - doorRight, WallHeight, WallThickness), CafeWall);
            Box("CafeLintel", new Vector3(1f, (DoorHeight + WallHeight) / 2f, front), new Vector3(DoorWidth, WallHeight - DoorHeight, WallThickness), CafeWall);
            Box("CafeAwning", new Vector3(1f, DoorHeight + 0.35f, front - 0.45f), new Vector3(4f, 0.08f, 0.9f), CafeTrim);
            Sign("MAPLE CAFE", new Vector3(1f, WallHeight - 0.25f, front - 0.12f));

            // 카운터: 직원은 뒤(z 10.3), 손님은 앞(z 8.9 근처)에 선다
            Box("Counter", new Vector3(1f, 0.32f, 9.6f), new Vector3(3.2f, 0.64f, 0.7f), Wood);
            Box("CounterTop", new Vector3(1f, 0.66f, 9.6f), new Vector3(3.4f, 0.05f, 0.8f), CafeTrim);
            Box("MenuBoard", new Vector3(1f, 1.7f, back - 0.12f), new Vector3(2.2f, 0.8f, 0.04f), PlaceholderDollLooks.Charcoal);

            Table(new Vector3(-1.6f, 0f, 6.3f));
            Table(new Vector3(-1.6f, 0f, 8.2f));
            Table(new Vector3(3.6f, 0f, 7.6f));
        }

        private void BuildBlocks()
        {
            // 북쪽 건물(카페 양옆)과 남쪽 건물. 문은 없고 벽만 있다.
            float[] northX = { -15f, -8.5f, 10f, 16.5f };
            float[] southX = { -14f, -6f, 3f, 12f };
            for (int i = 0; i < northX.Length; i++)
            {
                Box($"BlockNorth{i}", new Vector3(northX[i], 1.5f, 8f), new Vector3(5.5f, 3f + i % 2, 7f), BuildingColors[i % BuildingColors.Length]);
            }

            for (int i = 0; i < southX.Length; i++)
            {
                Box($"BlockSouth{i}", new Vector3(southX[i], 1.4f, -8f), new Vector3(6f, 2.8f + (i + 1) % 2, 6.5f), BuildingColors[(i + 2) % BuildingColors.Length]);
            }
        }

        private void BuildStreetProps()
        {
            foreach (float x in new[] { -18f, -11f, -4f, 7f, 13f, 19f })
            {
                Tree(new Vector3(x, 0f, -3.6f));
            }

            foreach (float x in new[] { -12f, 6.5f, 14f })
            {
                Tree(new Vector3(x, 0f, 3.6f));
            }

            Box("Bench", new Vector3(-8f, 0.22f, -3.7f), new Vector3(1.3f, 0.08f, 0.4f), Wood);
            Box("BenchBack", new Vector3(-8f, 0.45f, -3.88f), new Vector3(1.3f, 0.4f, 0.06f), Wood);
            Box("BusStopPole", new Vector3(-16f, 0.9f, -2.3f), new Vector3(0.08f, 1.8f, 0.08f), PlaceholderDollLooks.Charcoal);
            Box("BusStopSign", new Vector3(-16f, 1.75f, -2.3f), new Vector3(0.5f, 0.35f, 0.04f), CafeTrim);
            Sign("BUS 12", new Vector3(-16f, 1.75f, -2.33f), 0.025f);
        }

        private void BuildBounds()
        {
            // 보이지 않는 벽: 마을 밖으로 걸어 나가지 않게 한다
            foreach (float x in new[] { -21f, 21f })
            {
                InvisibleWall(new Vector3(x, 1f, 0f), new Vector3(0.5f, 2f, 34f));
            }

            foreach (float z in new[] { -12f, 12.5f })
            {
                InvisibleWall(new Vector3(0f, 1f, z), new Vector3(44f, 2f, 0.5f));
            }
        }

        private void Table(Vector3 position)
        {
            Shape(PrimitiveType.Cylinder, "TableTop", position + new Vector3(0f, 0.48f, 0f), new Vector3(0.7f, 0.025f, 0.7f), Wood, true);
            Shape(PrimitiveType.Cylinder, "TableLeg", position + new Vector3(0f, 0.24f, 0f), new Vector3(0.08f, 0.24f, 0.08f), PlaceholderDollLooks.Charcoal, false);
            Shape(PrimitiveType.Cylinder, "Stool", position + new Vector3(0.55f, 0.16f, 0f), new Vector3(0.32f, 0.16f, 0.32f), CafeTrim, true);
        }

        private void Tree(Vector3 position)
        {
            Shape(PrimitiveType.Cylinder, "TreeTrunk", position + new Vector3(0f, 0.6f, 0f), new Vector3(0.18f, 0.6f, 0.18f), Wood, true);
            Shape(PrimitiveType.Sphere, "TreeCrown", position + new Vector3(0f, 1.6f, 0f), new Vector3(1.2f, 1.1f, 1.2f), PlaceholderDollLooks.Sage, false);
        }

        private void Sign(string text, Vector3 position, float characterSize = 0.05f)
        {
            var signObject = new GameObject($"Sign_{text}");
            signObject.transform.SetParent(root, false);
            signObject.transform.position = position;
            var mesh = signObject.AddComponent<TextMesh>();
            mesh.text = text;
            mesh.font = signFont;
            mesh.fontSize = 64;
            mesh.characterSize = characterSize;
            mesh.anchor = TextAnchor.MiddleCenter;
            mesh.color = PlaceholderDollLooks.Charcoal;
            signObject.GetComponent<MeshRenderer>().sharedMaterial = signFont.material;
        }

        private void Box(string name, Vector3 center, Vector3 size, Color color)
        {
            Shape(PrimitiveType.Cube, name, center, size, color, true);
        }

        private void Shape(PrimitiveType shape, string name, Vector3 center, Vector3 scale, Color color, bool solid)
        {
            GameObject part = GameObject.CreatePrimitive(shape);
            part.name = name;
            part.transform.SetParent(root, false);
            part.transform.position = center;
            part.transform.localScale = scale;
            part.GetComponent<Renderer>().sharedMaterial = PlaceholderDollBuilder.MatteMaterial(color, matteBaseMaterial);
            if (!solid)
            {
                Object.Destroy(part.GetComponent<Collider>());
            }
        }

        private void InvisibleWall(Vector3 center, Vector3 size)
        {
            var wall = new GameObject("Bound", typeof(BoxCollider));
            wall.transform.SetParent(root, false);
            wall.transform.position = center;
            wall.GetComponent<BoxCollider>().size = size;
        }
    }
}
