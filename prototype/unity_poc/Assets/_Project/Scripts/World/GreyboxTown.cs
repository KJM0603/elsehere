using System.Collections.Generic;
using UnityEngine;
using P = A305.World.TownPalette;

namespace A305.World
{
    /// <summary>
    /// 기본 도형으로 만든 거리 하나와 들어갈 수 있는 카페 하나. 인형(키 약 1.2) 기준 크기다.
    /// 중심 도로는 x축을 따라 z = 0에 있고, 카페는 북쪽(z &gt; 4) 가운데, 문은 남쪽 벽에 있다.
    /// 꾸밈은 참고 그림 "BRICK MAINSTREET v2"(붉은 벽돌 상점가)를 따른다(S15P31A305-213):
    /// 북쪽은 서점·잡화점·카페·호텔·울타리 집, 남쪽은 빵집·꽃집·우체국·세탁소, 그 바깥은 배경 건물·언덕·구름.
    /// 카페는 2층에 지붕이 있지만, 플레이어가 안에 들어가면 위층과 지붕을 숨겨(<see cref="CutawayWhenInside"/>)
    /// 3인칭 카메라가 위에서 실내를 내려다볼 수 있다. 게임 동작(이동·충돌·NPC 위치·경로)은 꾸미기 전과 같다.
    /// </summary>
    public class GreyboxTown
    {
        private const float WallHeight = 2.6f;
        private const float UpperHeight = 4.9f;
        private const float WallThickness = 0.2f;
        private const float DoorWidth = 1.4f;
        private const float DoorHeight = 1.8f;
        private const float NorthFrontZ = 4.15f;
        private const float SouthFrontZ = -4.75f;

        // 횡단보도 가운데 x
        private static readonly float[] CrosswalkX = { -14.5f, 6.2f };

        private readonly TownKit kit;
        private readonly TownProps props;
        private readonly TownFacades facades;
        private readonly List<GameObject> cafeUpper = new List<GameObject>();
        private readonly List<Renderer[]> seeThroughGroups = new List<Renderer[]>();
        private Transform root;

        public GreyboxTown(Material matteBaseMaterial, Font signFont)
        {
            kit = new TownKit(matteBaseMaterial, signFont);
            props = new TownProps(kit);
            facades = new TownFacades(kit, props);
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

            BuildStreet();
            BuildCafe();
            BuildNorthBlocks();
            BuildSouthBlocks();
            BuildHouse();
            BuildStreetProps();
            BuildBackdrop();
            BuildBounds();

            MergeMeshes();
        }

        // 조각 수천 개를 재질별로 합쳐 그리기 호출을 줄인다(WebGL 렉). 숨겼다 보였다 하는 묶음은 묶음 안에서만 합친다
        private void MergeMeshes()
        {
            var keepSeparate = new HashSet<Renderer>();
            foreach (Transform group in kit.SeeThroughGroups)
            {
                Renderer[] parts = TownMeshMerger.MergeGroup(group, group.GetComponentsInChildren<Renderer>());
                seeThroughGroups.Add(parts);
                keepSeparate.UnionWith(parts);
            }

            foreach (GameObject upper in cafeUpper)
            {
                keepSeparate.UnionWith(TownMeshMerger.MergeGroup(upper.transform, upper.GetComponentsInChildren<Renderer>()));
            }

            (int mergedParts, int meshes) = TownMeshMerger.MergeRest(root, keepSeparate);
            Debug.Log($"[Town] 조각 {mergedParts}개를 메시 {meshes}개로 합침, 따로 둔 그림 {keepSeparate.Count}개");
        }

        /// <summary>
        /// 보기 도우미를 붙인다: 플레이어가 카페 안에 있으면 카페 위층·지붕을 숨기고,
        /// 카메라와 플레이어 사이의 잎·가로등·차양 같은 소품을 숨긴다.
        /// </summary>
        public void AttachViewHelpers(Transform player, Transform cameraTransform)
        {
            root.gameObject.AddComponent<CutawayWhenInside>().Initialize(player, IsInsideCafe, cafeUpper.ToArray());
            root.gameObject.AddComponent<SeeThroughOccluders>().Initialize(cameraTransform, player, seeThroughGroups);
        }

        private void BuildStreet()
        {
            kit.SurfaceBox(root, "Ground", new Vector3(0f, -0.05f, 0f), new Vector3(140f, 0.1f, 120f), TownSurface.Grass);
            kit.SurfaceBox(root, "Road", new Vector3(0f, 0.005f, 0f), new Vector3(120f, 0.01f, 4f), TownSurface.Asphalt);
            float northDepth = NorthFrontZ - 2f;
            float southDepth = -2f - SouthFrontZ;
            kit.SurfaceBox(root, "SidewalkNorth", new Vector3(0f, 0.04f, 2f + northDepth / 2f), new Vector3(120f, 0.08f, northDepth), TownSurface.Pavers);
            kit.SurfaceBox(root, "SidewalkSouth", new Vector3(0f, 0.04f, -2f - southDepth / 2f), new Vector3(120f, 0.08f, southDepth), TownSurface.Pavers);
            foreach (float side in new[] { -1f, 1f })
            {
                kit.Box(root, "Curb", new Vector3(0f, 0.05f, side * 2.06f), new Vector3(120f, 0.1f, 0.14f), P.Curb, false);
            }

            // 가운데 노란 겹선: 횡단보도 자리는 비운다
            float start = -60f;
            foreach (float crossX in CrosswalkX)
            {
                CenterLine(start, crossX - 1.9f);
                start = crossX + 1.9f;
            }

            CenterLine(start, 60f);

            foreach (float crossX in CrosswalkX)
            {
                for (int i = 0; i < 6; i++)
                {
                    float x = crossX - 1.45f + i * 0.58f;
                    kit.Box(root, "CrosswalkStripe", new Vector3(x, 0.012f, 0f), new Vector3(0.32f, 0.006f, 3.4f), P.Stripe, false);
                }

                foreach (float side in new[] { -1f, 1f })
                {
                    kit.Box(root, "TactilePad", new Vector3(crossX, 0.082f, side * 2.35f), new Vector3(1.3f, 0.006f, 0.32f), P.TactilePaving, false);
                }
            }
        }

        private void CenterLine(float fromX, float toX)
        {
            foreach (float side in new[] { -1f, 1f })
            {
                kit.Box(root, "CenterLine", new Vector3((fromX + toX) / 2f, 0.012f, side * 0.08f), new Vector3(toX - fromX, 0.006f, 0.07f), P.LaneYellow, false);
            }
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
            const TownSurface brick = TownSurface.Brick;

            kit.SurfaceBox(root, "CafeFloor", new Vector3(1f, 0.02f, midZ), new Vector3(right - left, 0.04f, back - front), TownSurface.Planks);
            kit.SurfaceBox(root, "CafeWallBack", new Vector3(1f, WallHeight / 2f, back), new Vector3(right - left, WallHeight, WallThickness), brick);
            kit.SurfaceBox(root, "CafeWallLeft", new Vector3(left, WallHeight / 2f, midZ), new Vector3(WallThickness, WallHeight, back - front), brick);
            kit.SurfaceBox(root, "CafeWallRight", new Vector3(right, WallHeight / 2f, midZ), new Vector3(WallThickness, WallHeight, back - front), brick);
            kit.SurfaceBox(root, "CafeWallFrontLeft", new Vector3((left + doorLeft) / 2f, WallHeight / 2f, front), new Vector3(doorLeft - left, WallHeight, WallThickness), brick);
            kit.SurfaceBox(root, "CafeWallFrontRight", new Vector3((doorRight + right) / 2f, WallHeight / 2f, front), new Vector3(right - doorRight, WallHeight, WallThickness), brick);
            kit.SurfaceBox(root, "CafeLintel", new Vector3(1f, (DoorHeight + WallHeight) / 2f, front), new Vector3(DoorWidth, WallHeight - DoorHeight, WallThickness), brick);

            BuildCafeUpper(left, right, front, back);
            BuildCafeFront(front);
            BuildCafeInterior(left, right, front, back);
        }

        // 2층 벽·창·벽등·지붕. 플레이어가 카페 안에 있으면 통째로 숨는다.
        private void BuildCafeUpper(float left, float right, float front, float back)
        {
            Transform upper = kit.Group(root, "CafeUpper", Vector3.zero);
            cafeUpper.Add(upper.gameObject);
            float height = UpperHeight - WallHeight;
            float y = (WallHeight + UpperHeight) / 2f;
            float midZ = (front + back) / 2f;
            const TownSurface brick = TownSurface.Brick;
            kit.SurfaceBox(upper, "UpperFront", new Vector3(1f, y, front), new Vector3(right - left, height, WallThickness), brick);
            kit.SurfaceBox(upper, "UpperBack", new Vector3(1f, y, back), new Vector3(right - left, height, WallThickness), brick);
            kit.SurfaceBox(upper, "UpperLeft", new Vector3(left, y, midZ), new Vector3(WallThickness, height, back - front), brick);
            kit.SurfaceBox(upper, "UpperRight", new Vector3(right, y, midZ), new Vector3(WallThickness, height, back - front), brick);
            kit.Box(upper, "Roof", new Vector3(1f, UpperHeight + 0.04f, midZ), new Vector3(right - left + 0.2f, 0.08f, back - front + 0.2f), P.RoofTop);
            kit.Box(upper, "RoofUnit", new Vector3(3f, UpperHeight + 0.35f, 9.5f), new Vector3(1.1f, 0.55f, 0.8f), P.Chrome);
            kit.Box(upper, "Chimney", new Vector3(-2f, UpperHeight + 0.5f, 10.2f), new Vector3(0.5f, 1f, 0.5f), P.BrickDeep);

            Transform face = kit.Group(upper, "UpperFace", new Vector3(1f, 0f, front - WallThickness / 2f));
            facades.Cornice(face, right - left + 0.1f, UpperHeight + 0.08f);
            facades.WindowRow(face, right - left, 3.8f, 4, 0.85f, 1.0f, 2, 40);
            foreach (float x in new[] { -2.35f, 2.35f })
            {
                props.WallLamp(face, new Vector3(x, 2.95f, 0f));
            }
            foreach (float side in new[] { -1f, 1f })
            {
                kit.Box(face, "Pilaster", new Vector3(side * ((right - left) / 2f - 0.05f), y, -0.03f), new Vector3(0.2f, height, 0.07f), P.Trim, false);
            }
        }

        // 1층 앞: 진열창 둘, 문틀, 초록 차양, 바깥 자리 (차양 위 벽등은 위층 쪽에 있다)
        private void BuildCafeFront(float front)
        {
            Transform face = kit.Group(root, "CafeFace", new Vector3(1f, 0f, front - WallThickness / 2f));
            facades.Band(face, 8.1f, WallHeight + 0.02f);
            foreach (float side in new[] { -1f, 1f })
            {
                facades.Storefront(face, side * 2.35f, 0.5f, 2.3f, 1.15f, P.WindowFrame);
                kit.Box(face, "DoorTrim", new Vector3(side * (DoorWidth / 2f + 0.05f), DoorHeight / 2f, -0.03f), new Vector3(0.1f, DoorHeight, 0.06f), P.WindowFrame, false);
                kit.Box(face, "Pilaster", new Vector3(side * 3.95f, WallHeight / 2f, -0.03f), new Vector3(0.2f, WallHeight, 0.07f), P.Trim, false);
            }

            kit.Box(face, "DoorTrimTop", new Vector3(0f, DoorHeight + 0.05f, -0.03f), new Vector3(DoorWidth + 0.2f, 0.1f, 0.06f), P.WindowFrame, false);
            facades.Awning(face, 0f, 7.6f, 2.48f, 35f, 0.95f, new[] { P.AwningGreen, P.AwningGreen * 0.9f }, 0.5f, "MAPLE CAFE", P.SignText);

            // 바깥 자리: 둥근 탁자와 의자 둘, 화분 둘(문 양옆), 입간판
            Vector3 table = new Vector3(-2.1f, 0.08f, 3.35f);
            CafeTable(root, table, P.Iron, P.Wood);
            props.Planter(root, new Vector3(-0.2f, 0.08f, 3.85f), 0.5f, P.Trim, P.FlowerWhite, 41);
            props.Planter(root, new Vector3(2.2f, 0.08f, 3.85f), 0.5f, P.Trim, P.FlowerWhite, 42);
            Transform board = kit.Group(root, "ChalkBoard", new Vector3(-0.9f, 0.08f, 3.55f), 20f);
            kit.Box(board, "Board", new Vector3(0f, 0.38f, 0f), new Vector3(0.5f, 0.7f, 0.05f), P.Iron, false).transform.localRotation = Quaternion.Euler(-10f, 0f, 0f);
            kit.Box(board, "Frame", new Vector3(0f, 0.38f, 0.02f), new Vector3(0.58f, 0.78f, 0.04f), P.Wood, false).transform.localRotation = Quaternion.Euler(-10f, 0f, 0f);
            kit.Sign(board, "COFFEE\n& TEA", new Vector3(0f, 0.42f, -0.06f), 0.09f, P.SignText, new Vector3(-10f, 0f, 0f));
        }

        // 실내: 벽돌이 드러난 벽, 나무 바닥, 카운터·에스프레소 기계·진열장, 메뉴판, 선반, 탁자·의자, 매단 등, 화분
        private void BuildCafeInterior(float left, float right, float front, float back)
        {
            // 직원은 카운터 뒤(z 10.3), 손님은 앞(z 8.9 근처)에 선다
            kit.Box(root, "Counter", new Vector3(1f, 0.34f, 9.6f), new Vector3(3.2f, 0.64f, 0.7f), P.WoodDark);
            kit.Box(root, "CounterPanel", new Vector3(1f, 0.34f, 9.24f), new Vector3(3.0f, 0.5f, 0.02f), P.Wood, false);
            kit.Box(root, "CounterTop", new Vector3(1f, 0.68f, 9.6f), new Vector3(3.4f, 0.05f, 0.8f), P.AwningGreen);
            // 에스프레소 기계: 몸통, 앞판, 추출구 둘, 잔 둘
            kit.Box(root, "Espresso", new Vector3(2.1f, 0.86f, 9.8f), new Vector3(0.5f, 0.32f, 0.32f), P.Chrome, false);
            kit.Box(root, "EspressoTop", new Vector3(2.1f, 1.04f, 9.8f), new Vector3(0.52f, 0.04f, 0.34f), P.Iron, false);
            kit.Box(root, "EspressoPanel", new Vector3(2.1f, 0.92f, 9.63f), new Vector3(0.4f, 0.12f, 0.02f), P.AwningRed, false);
            foreach (float side in new[] { -1f, 1f })
            {
                kit.Shape(root, PrimitiveType.Cylinder, "Group", new Vector3(2.1f + side * 0.12f, 0.8f, 9.6f), new Vector3(0.07f, 0.03f, 0.07f), P.Iron, false);
                kit.Shape(root, PrimitiveType.Cylinder, "Cup", new Vector3(2.1f + side * 0.12f, 0.74f, 9.6f), new Vector3(0.07f, 0.035f, 0.07f), P.Trim, false);
            }

            // 케이크 진열대: 크림 받침 위 나무 판, 빵과 조각 케이크
            kit.Box(root, "PastryStand", new Vector3(0.0f, 0.75f, 9.6f), new Vector3(0.95f, 0.08f, 0.5f), P.Trim, false);
            kit.Box(root, "PastryBoard", new Vector3(0.0f, 0.8f, 9.6f), new Vector3(0.85f, 0.02f, 0.42f), P.Wood, false);
            for (int i = 0; i < 4; i++)
            {
                float x = -0.3f + i * 0.2f;
                Color pastry = i % 2 == 0 ? P.Cardboard : P.FlowerPink;
                kit.Shape(root, PrimitiveType.Sphere, "Pastry", new Vector3(x, 0.85f, 9.55f), new Vector3(0.14f, 0.08f, 0.14f), pastry, false);
            }

            kit.Shape(root, PrimitiveType.Cylinder, "Cake", new Vector3(0.15f, 0.86f, 9.72f), new Vector3(0.2f, 0.05f, 0.2f), P.Trim, false);
            kit.Shape(root, PrimitiveType.Sphere, "Berry", new Vector3(0.15f, 0.92f, 9.72f), Vector3.one * 0.05f, P.HydrantRed, false);

            kit.Box(root, "MenuBoard", new Vector3(1f, 1.7f, back - 0.14f), new Vector3(2.2f, 0.8f, 0.04f), P.Iron, false);
            kit.Box(root, "MenuFrame", new Vector3(1f, 1.7f, back - 0.12f), new Vector3(2.32f, 0.92f, 0.03f), P.Wood, false);
            kit.Sign(root, "MAPLE CAFE\ncoffee · tea · cake", new Vector3(1f, 1.72f, back - 0.17f), 0.12f, P.SignText);
            foreach (float x in new[] { -1.6f, 3.6f })
            {
                kit.Box(root, "Shelf", new Vector3(x, 1.5f, back - 0.25f), new Vector3(1.3f, 0.05f, 0.25f), P.Wood, false);
                for (int i = 0; i < 4; i++)
                {
                    kit.Shape(root, PrimitiveType.Cylinder, "Cup", new Vector3(x - 0.45f + i * 0.3f, 1.6f, back - 0.25f), new Vector3(0.12f, 0.07f, 0.12f), i % 2 == 0 ? P.Trim : P.AwningGreen, false);
                }
            }

            CafeTable(root, new Vector3(-1.6f, 0.04f, 6.3f), P.Iron, P.Wood);
            CafeTable(root, new Vector3(-1.6f, 0.04f, 8.2f), P.Iron, P.Wood);
            CafeTable(root, new Vector3(3.6f, 0.04f, 7.6f), P.Iron, P.Wood);

            // 매단 등은 탁자 위에만 둔다(가운데 통로에 두면 카운터와 Emma를 가림)
            foreach (Vector3 spot in new[] { new Vector3(-1.6f, 0f, 6.3f), new Vector3(-1.6f, 0f, 8.2f), new Vector3(3.6f, 0f, 7.6f) })
            {
                Transform pendant = kit.Group(root, "Pendant", spot);
                kit.Shape(pendant, PrimitiveType.Cylinder, "Cord", new Vector3(0f, 2.4f, 0f), new Vector3(0.02f, 0.2f, 0.02f), P.Iron, false);
                kit.Shape(pendant, PrimitiveType.Sphere, "Shade", new Vector3(0f, 2.18f, 0f), new Vector3(0.36f, 0.2f, 0.36f), P.AwningGreen, false);
                kit.Shape(pendant, PrimitiveType.Sphere, "Bulb", new Vector3(0f, 2.1f, 0f), new Vector3(0.14f, 0.12f, 0.14f), P.LampGlow, false);
                kit.SeeThrough(pendant);
            }

            props.Planter(root, new Vector3(left + 0.45f, 0.04f, back - 0.45f), 0.45f, P.Trim, P.FlowerWhite, 43);
            props.Planter(root, new Vector3(right - 0.45f, 0.04f, front + 0.45f), 0.45f, P.Trim, P.FlowerPink, 44);
            kit.Box(root, "Rug", new Vector3(1f, 0.045f, 6.6f), new Vector3(1.6f, 0.01f, 2.4f), P.AwningRed * 0.9f, false);

            // 앞벽 안쪽에도 진열창(안에서 보이게). 안쪽 면에서 실내(+Z)를 본다
            Transform inner = kit.Group(root, "CafeInnerFace", new Vector3(1f, 0f, front + WallThickness / 2f), 180f);
            foreach (float side in new[] { -1f, 1f })
            {
                facades.Storefront(inner, side * 2.35f, 0.5f, 2.3f, 1.15f, P.WindowFrame);
            }
        }

        // 둥근 탁자 하나와 양옆 의자
        private void CafeTable(Transform parent, Vector3 position, Color metal, Color wood)
        {
            Transform table = kit.Group(parent, "CafeTable", position);
            kit.Shape(table, PrimitiveType.Cylinder, "TableTop", new Vector3(0f, 0.48f, 0f), new Vector3(0.7f, 0.025f, 0.7f), wood, true);
            kit.Shape(table, PrimitiveType.Cylinder, "TableLeg", new Vector3(0f, 0.24f, 0f), new Vector3(0.07f, 0.24f, 0.07f), metal, false);
            kit.Shape(table, PrimitiveType.Cylinder, "TableFoot", new Vector3(0f, 0.015f, 0f), new Vector3(0.36f, 0.015f, 0.36f), metal, false);
            foreach (float side in new[] { -1f, 1f })
            {
                Transform chair = kit.Group(table, "Chair", new Vector3(side * 0.6f, 0f, 0f), side * 90f);
                kit.Box(chair, "Seat", new Vector3(0f, 0.3f, 0f), new Vector3(0.36f, 0.05f, 0.36f), wood, true);
                kit.Box(chair, "Back", new Vector3(0f, 0.52f, 0.17f), new Vector3(0.36f, 0.4f, 0.04f), wood, false);
                foreach (Vector2 leg in new[] { new Vector2(-0.15f, -0.15f), new Vector2(0.15f, -0.15f), new Vector2(-0.15f, 0.15f), new Vector2(0.15f, 0.15f) })
                {
                    kit.Box(chair, "Leg", new Vector3(leg.x, 0.14f, leg.y), new Vector3(0.035f, 0.28f, 0.035f), metal, false);
                }
            }
        }

        private void BuildNorthBlocks()
        {
            // 서점 (x -15)
            Transform books = facades.Building(root, "Books", new Vector3(-15f, 0f, NorthFrontZ), 0f, 5.5f, 7f, 5.4f, TownSurface.Brick);
            ShopFront(books, 5.5f, 1.3f, 2.75f);
            facades.SignBand(books, "BOOKS", -0.9f, 2.38f, 2.4f, 0.42f, P.AwningGreen, P.SignText);
            facades.WindowRow(books, 5.5f, 4.0f, 3, 0.85f, 1.0f, 2, 50);

            // 잡화점 (x -8.5): 사암 벽, 빨강·크림 줄무늬 차양, 위에 글자 간판과 갓 등
            Transform store = facades.Building(root, "GeneralStore", new Vector3(-8.5f, 0f, NorthFrontZ), 0f, 5.5f, 7f, 5.2f, TownSurface.Sandstone);
            ShopFront(store, 5.5f, 0f, 3.65f);
            facades.Awning(store, 0f, 5f, 2.45f, 40f, 0.85f, new[] { P.AwningRed, P.Trim }, 0.42f, null, P.SignText);
            facades.SignBand(store, "GENERAL STORE", 0f, 2.95f, 4.4f, 0.42f, P.Trim, P.WindowFrame);
            foreach (float x in new[] { -1.6f, 0f, 1.6f })
            {
                props.WallLamp(store, new Vector3(x, 3.4f, 0f));
            }

            facades.WindowRow(store, 5.5f, 4.3f, 2, 1.1f, 0.8f, 1);
            ProduceCrate(new Vector3(-10f, 0.08f, 3.7f), new[] { P.HydrantRed, P.LaneYellow });
            ProduceCrate(new Vector3(-7f, 0.08f, 3.7f), new[] { P.Leaf, P.Cardboard });

            // 호텔 (x 10): 3층, 반원 차양, 세로 간판, 꽃 상자
            Transform hotel = facades.Building(root, "Hotel", new Vector3(10f, 0f, NorthFrontZ), 0f, 5.5f, 7f, 6.8f, TownSurface.Brick);
            facades.Band(hotel, 5.5f, 2.75f);
            facades.Band(hotel, 5.5f, 4.75f);
            facades.Door(hotel, 0f, 1.1f, 1.8f, P.WindowFrame);
            facades.DomeAwning(hotel, 0f, 1.7f, 2.15f, 0.45f, P.AwningGreen, "HOTEL");
            foreach (float side in new[] { -1f, 1f })
            {
                facades.Window(hotel, side * 1.75f, 1.25f, 0.9f, 1.0f, true);
                props.WallLamp(hotel, new Vector3(side * 0.95f, 1.6f, 0f));
            }

            foreach (float x in new[] { -1.75f, -0.25f, 1.25f })
            {
                facades.Window(hotel, x, 3.75f, 0.85f, 1.0f, x < 0f);
                props.FlowerBox(hotel, new Vector3(x, 3.03f, -0.02f), 0.95f, 60 + (int)(x * 4f));
                facades.Window(hotel, x, 5.75f, 0.85f, 1.0f, x > 0f);
            }

            facades.VerticalSign(hotel, "HOTEL", 2.25f, 4.6f, 0.42f);
            props.Planter(root, new Vector3(8.9f, 0.08f, 3.8f), 0.5f, P.Iron, P.FlowerWhite, 61);
            props.Planter(root, new Vector3(11.1f, 0.08f, 3.8f), 0.5f, P.Iron, P.FlowerWhite, 62);
        }

        private void BuildSouthBlocks()
        {
            // 남쪽 건물은 도로(북쪽)를 보게 180도 돌린다. 그룹 안의 +X는 세계의 -X다
            Transform bakery = facades.Building(root, "Bakery", new Vector3(-14f, 0f, SouthFrontZ), 180f, 6f, 6.5f, 5f, TownSurface.Brick);
            ShopFront(bakery, 6f, 0f, 2.75f);
            facades.Awning(bakery, 0f, 5.4f, 2.45f, 40f, 0.85f, new[] { P.AwningRed, P.AwningRed * 0.9f }, 0.45f, "BAKERY", P.SignText);
            facades.WindowRow(bakery, 6f, 3.75f, 3, 0.85f, 1.0f, 2, 70);

            Transform flowers = facades.Building(root, "Flowers", new Vector3(-6f, 0f, SouthFrontZ), 180f, 6f, 6.5f, 4.6f, TownSurface.Sandstone);
            ShopFront(flowers, 6f, 1.5f, 2.75f);
            facades.Awning(flowers, 0f, 5.4f, 2.45f, 40f, 0.85f, new[] { P.AwningGreen, P.Trim }, 0.45f, "FLOWERS", P.SignText);
            facades.WindowRow(flowers, 6f, 3.6f, 3, 0.85f, 0.85f, 3);
            props.Planter(root, new Vector3(-6.4f, 0.08f, -4.4f), 0.7f, P.Trim, P.FlowerPink, 71);
            props.Planter(root, new Vector3(-4.0f, 0.08f, -4.4f), 0.7f, P.Trim, P.FlowerWhite, 72);

            Transform post = facades.Building(root, "PostOffice", new Vector3(3f, 0f, SouthFrontZ), 180f, 6f, 6.5f, 5.8f, TownSurface.Brick);
            ShopFront(post, 6f, 0f, 2.75f);
            facades.SignBand(post, "POST OFFICE", 0f, 2.38f, 3.6f, 0.42f, P.Navy, P.Gold);
            facades.WindowRow(post, 6f, 3.9f, 4, 0.75f, 1.0f, 3, 80);

            Transform laundry = facades.Building(root, "Laundry", new Vector3(12f, 0f, SouthFrontZ), 180f, 6f, 6.5f, 4.8f, TownSurface.Sandstone);
            ShopFront(laundry, 6f, -1.5f, 2.75f);
            facades.Awning(laundry, 0f, 5.4f, 2.45f, 40f, 0.85f, new[] { P.Navy, P.Trim }, 0.45f, "LAUNDRY", P.SignText);
            facades.WindowRow(laundry, 6f, 3.65f, 3, 0.85f, 0.9f, 2);
        }

        // 1층 가게 앞: 가로 띠, 문, 문 양옆 진열창
        private void ShopFront(Transform building, float width, float doorX, float bandY)
        {
            facades.Band(building, width, bandY);
            facades.Door(building, doorX, 0.95f, 1.75f, P.WindowFrame);
            float leftFrom = -width / 2f + 0.4f;
            float leftTo = doorX - 0.7f;
            float rightFrom = doorX + 0.7f;
            float rightTo = width / 2f - 0.4f;
            if (leftTo - leftFrom > 0.6f)
            {
                facades.Storefront(building, (leftFrom + leftTo) / 2f, 0.45f, leftTo - leftFrom, 1.2f, P.WindowFrame);
            }

            if (rightTo - rightFrom > 0.6f)
            {
                facades.Storefront(building, (rightFrom + rightTo) / 2f, 0.45f, rightTo - rightFrom, 1.2f, P.WindowFrame);
            }
        }

        // 잡화점 앞 과일 상자
        private void ProduceCrate(Vector3 position, Color[] fruit)
        {
            Transform crate = kit.Group(root, "ProduceCrate", position);
            kit.Box(crate, "Stand", new Vector3(0f, 0.2f, 0f), new Vector3(1f, 0.4f, 0.5f), P.Wood);
            for (int i = 0; i < 2; i++)
            {
                float x = -0.25f + i * 0.5f;
                kit.Box(crate, "Crate", new Vector3(x, 0.46f, 0f), new Vector3(0.46f, 0.12f, 0.44f), P.WoodDark, false);
                for (int j = 0; j < 6; j++)
                {
                    var spot = new Vector3(x - 0.13f + (j % 3) * 0.13f, 0.56f, -0.09f + (j / 3) * 0.18f);
                    kit.Shape(crate, PrimitiveType.Sphere, "Fruit", spot, Vector3.one * 0.14f, fruit[i], false);
                }
            }
        }

        // 울타리 뒤 하늘색 집(박공지붕이 길을 봄, 현관)
        private void BuildHouse()
        {
            const float width = 5f;
            const float depth = 4.5f;
            const float wallHeight = 2.9f;
            const float roofRise = 1.4f;
            Transform house = kit.Group(root, "House", new Vector3(16.5f, 0f, 6.6f));
            kit.SurfaceBox(house, "Body", new Vector3(0f, wallHeight / 2f, depth / 2f), new Vector3(width, wallHeight, depth), TownSurface.Siding);

            // 박공: 45도 돌린 상자를 늘려 삼각 벽을 만들고(아래 반은 몸통 속), 양쪽 지붕판을 얹는다
            Transform gable = kit.Group(house, "Gable", new Vector3(0f, wallHeight, depth / 2f));
            gable.localScale = new Vector3(width, roofRise * 2f, depth);
            kit.Shape(gable, PrimitiveType.Cube, "GableFill", Vector3.zero, new Vector3(0.7071f, 0.7071f, 1f), P.HouseSiding, false, new Vector3(0f, 0f, 45f));
            float slope = Mathf.Atan2(roofRise, width / 2f) * Mathf.Rad2Deg;
            float run = Mathf.Sqrt(roofRise * roofRise + width * width / 4f);
            foreach (float side in new[] { -1f, 1f })
            {
                Vector3 normal = Quaternion.Euler(0f, 0f, -side * slope) * Vector3.up;
                Vector3 center = new Vector3(side * width / 4f, wallHeight + roofRise / 2f, depth / 2f) + normal * 0.06f;
                kit.Box(house, "RoofPlane", center, new Vector3(run + 0.35f, 0.12f, depth + 0.5f), P.HouseRoof, false).transform.localRotation = Quaternion.Euler(0f, 0f, -side * slope);
            }

            kit.Box(house, "Ridge", new Vector3(0f, wallHeight + roofRise + 0.08f, depth / 2f), new Vector3(0.16f, 0.1f, depth + 0.5f), P.HouseRoofLine, false);
            facades.Window(house, 0f, wallHeight + roofRise * 0.4f, 0.5f, 0.45f, true, true);
            foreach (float side in new[] { -1f, 1f })
            {
                facades.Window(house, side * 1.55f, 1.45f, 0.9f, 1.0f, side > 0f);
                kit.Box(house, "Corner", new Vector3(side * (width / 2f - 0.06f), wallHeight / 2f, -0.02f), new Vector3(0.14f, wallHeight, 0.06f), P.Fence, false);
            }

            // 현관: 문, 작은 지붕, 기둥, 바닥, 계단
            facades.Door(house, 0f, 0.9f, 1.75f, P.Fence);
            kit.Box(house, "PorchFloor", new Vector3(0f, 0.12f, -0.6f), new Vector3(2.1f, 0.24f, 1.2f), P.Trim);
            kit.Box(house, "PorchStep", new Vector3(0f, 0.06f, -1.35f), new Vector3(1.2f, 0.12f, 0.35f), P.Trim, false);
            kit.Box(house, "PorchRoof", new Vector3(0f, 2.2f, -0.65f), new Vector3(2.3f, 0.1f, 1.35f), P.HouseRoof, false);
            foreach (float side in new[] { -1f, 1f })
            {
                kit.Box(house, "PorchPost", new Vector3(side * 0.95f, 1.2f, -1.15f), new Vector3(0.1f, 1.95f, 0.1f), P.Fence, false);
                kit.Shape(house, PrimitiveType.Sphere, "Hedge", new Vector3(side * 1.8f, 0.3f, -0.45f), new Vector3(1.1f, 0.6f, 0.7f), P.LeafDark, false);
            }

            // 앞마당: 울타리(가운데 문 자리), 보도에서 현관까지 돌길
            props.PicketFence(root, new Vector3(14.05f, 0f, 4.45f), new Vector3(16.05f, 0f, 4.45f));
            props.PicketFence(root, new Vector3(16.95f, 0f, 4.45f), new Vector3(18.95f, 0f, 4.45f));
            for (int i = 0; i < 3; i++)
            {
                kit.Box(root, "Stepstone", new Vector3(16.5f, 0.02f, 4.75f + i * 0.4f), new Vector3(0.7f, 0.04f, 0.3f), P.Sidewalk, false);
            }

            props.Tree(root, new Vector3(18.6f, 0f, 5.6f), 0.8f, 90, false);
        }

        private void BuildStreetProps()
        {
            int seed = 100;
            foreach (float x in new[] { -18f, -11f, -4f, 7f, 13f, 19f })
            {
                props.Tree(root, new Vector3(x, 0.08f, -2.75f), 1f, seed++, true);
            }

            foreach (float x in new[] { -12f, 6.5f, 14f })
            {
                props.Tree(root, new Vector3(x, 0.08f, 2.75f), 1f, seed++, true);
            }

            foreach (float x in new[] { -18f, -9.8f, -1.2f, 8.8f, 17f })
            {
                props.StreetLamp(root, new Vector3(x, 0.08f, 2.4f));
            }

            foreach (float x in new[] { -20f, -6.8f, 1.5f, 10.5f, 16f })
            {
                props.StreetLamp(root, new Vector3(x, 0.08f, -2.4f));
            }

            props.Hydrant(root, new Vector3(12.4f, 0.08f, 2.45f));
            props.Hydrant(root, new Vector3(-1.6f, 0.08f, -2.45f));
            foreach (float crossX in CrosswalkX)
            {
                foreach (float side in new[] { -1f, 1f })
                {
                    props.Bollard(root, new Vector3(crossX - 1.0f, 0.08f, side * 2.3f));
                    props.Bollard(root, new Vector3(crossX + 1.0f, 0.08f, side * 2.3f));
                }
            }

            props.StreetNameSign(root, new Vector3(4.9f, 0.08f, 2.4f), "MAIN ST", "MAPLE AVE");
            props.PickupTruck(root, new Vector3(-9.5f, 0f, 1.15f), 0f);

            // 벤치: 나무 판 셋과 검은 다리
            Transform bench = kit.Group(root, "Bench", new Vector3(-8f, 0.08f, -3.75f));
            for (int i = 0; i < 3; i++)
            {
                kit.Box(bench, "Slat", new Vector3(0f, 0.22f, -0.12f + i * 0.12f), new Vector3(1.3f, 0.04f, 0.1f), P.Wood, i == 1);
            }

            kit.Box(bench, "BackSlatLow", new Vector3(0f, 0.4f, -0.18f), new Vector3(1.3f, 0.1f, 0.04f), P.Wood, false);
            kit.Box(bench, "BackSlatHigh", new Vector3(0f, 0.56f, -0.2f), new Vector3(1.3f, 0.1f, 0.04f), P.Wood, false);
            foreach (float side in new[] { -1f, 1f })
            {
                kit.Box(bench, "Leg", new Vector3(side * 0.55f, 0.1f, 0f), new Vector3(0.05f, 0.22f, 0.36f), P.Iron, false);
                kit.Box(bench, "Arm", new Vector3(side * 0.62f, 0.33f, -0.02f), new Vector3(0.05f, 0.05f, 0.4f), P.Iron, false);
            }

            // 버스 정류장 표지
            kit.Shape(root, PrimitiveType.Cylinder, "BusStopPole", new Vector3(-16f, 0.98f, -2.3f), new Vector3(0.08f, 0.9f, 0.08f), P.Iron, true);
            kit.Box(root, "BusStopSign", new Vector3(-16f, 1.75f, -2.3f), new Vector3(0.5f, 0.35f, 0.04f), P.StreetSignGreen, false);
            kit.Sign(root, "BUS 12", new Vector3(-16f, 1.75f, -2.33f), 0.16f, P.SignText);
        }

        // 거리 양끝으로 이어지는 가게 줄, 뒤쪽 건물 줄, 끝의 나무, 먼 언덕, 구름
        private void BuildBackdrop()
        {
            facades.BackdropRow(root, "NorthWest", -45f, -18.3f, NorthFrontZ, 0f, 1);
            facades.BackdropRow(root, "NorthEast", 20f, 45f, NorthFrontZ, 0f, 2);
            facades.BackdropRow(root, "SouthWest", -45f, -17.3f, SouthFrontZ, 180f, 3);
            facades.BackdropRow(root, "SouthEast", 15.3f, 45f, SouthFrontZ, 180f, 4);
            facades.BackdropRow(root, "RearNorth", -40f, 40f, 13f, 0f, 5);
            facades.BackdropRow(root, "RearSouth", -40f, 40f, -12.8f, 180f, 6);

            int seed = 200;
            for (float x = 23f; x < 56f; x += 6.5f)
            {
                foreach (float sign in new[] { -1f, 1f })
                {
                    props.Tree(root, new Vector3(sign * x, 0.08f, 2.75f), 1f, seed++, true);
                    props.Tree(root, new Vector3(sign * (x + 3f), 0.08f, -2.75f), 1f, seed++, true);
                }
            }

            foreach (float sign in new[] { -1f, 1f })
            {
                for (int i = 0; i < 7; i++)
                {
                    props.Tree(root, new Vector3(sign * (50f + (i % 2) * 4f), 0f, -15f + i * 5f), 2.2f, seed++, false);
                }

                // 먼 언덕: 납작한 큰 공
                kit.Shape(root, PrimitiveType.Sphere, "Hill", new Vector3(sign * 20f, -6f, sign * 62f), new Vector3(110f, 22f, 36f), P.LeafDark, false);
                kit.Shape(root, PrimitiveType.Sphere, "Hill", new Vector3(sign * 72f, -6f, 0f), new Vector3(36f, 22f, 110f), P.Leaf, false);
            }

            Vector3[] clouds =
            {
                new Vector3(-30f, 20f, 55f), new Vector3(10f, 24f, 60f), new Vector3(40f, 19f, 48f),
                new Vector3(-45f, 22f, -40f), new Vector3(5f, 21f, -58f), new Vector3(42f, 25f, -45f),
                new Vector3(65f, 22f, 10f), new Vector3(-62f, 20f, 15f),
            };
            for (int i = 0; i < clouds.Length; i++)
            {
                props.Cloud(root, clouds[i], 1.4f + (i % 3) * 0.4f, 300 + i);
            }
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

        private void InvisibleWall(Vector3 center, Vector3 size)
        {
            var wall = new GameObject("Bound", typeof(BoxCollider));
            wall.transform.SetParent(root, false);
            wall.transform.position = center;
            wall.GetComponent<BoxCollider>().size = size;
        }
    }
}
