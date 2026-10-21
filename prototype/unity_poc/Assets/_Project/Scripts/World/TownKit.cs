using System.Collections.Generic;
using A305.Npc;
using UnityEngine;

namespace A305.World
{
    /// <summary>무늬가 있는 면의 종류. 무늬 한 장이 덮는 크기는 <see cref="TownKit.TileMeters"/>다.</summary>
    public enum TownSurface
    {
        Brick,
        Sandstone,
        Siding,
        Pavers,
        Asphalt,
        Grass,
        Planks,
    }

    /// <summary>
    /// 마을 조각을 만드는 도구. 위치·회전은 모두 부모 기준(local)이다.
    /// 무늬 면(<see cref="SurfaceBox"/>)은 크기만큼 UV를 늘려, 상자 크기와 상관없이 벽돌 한 장 크기가 같다.
    /// </summary>
    public class TownKit
    {
        private readonly Material matteBaseMaterial;
        private readonly Font signFont;
        private readonly Dictionary<TownSurface, Material> surfaceMaterials = new Dictionary<TownSurface, Material>();

        public TownKit(Material matteBaseMaterial, Font signFont)
        {
            this.matteBaseMaterial = matteBaseMaterial;
            this.signFont = signFont;
        }

        /// <summary>카메라 시야를 가리면 숨길 소품 묶음(<see cref="SeeThroughOccluders"/>).</summary>
        public List<Renderer[]> SeeThroughGroups { get; } = new List<Renderer[]>();

        /// <summary>이 그룹 아래 그림 전부를 한 묶음으로 등록한다.</summary>
        public void SeeThrough(Transform group)
        {
            Renderer[] parts = group.GetComponentsInChildren<Renderer>();
            if (parts.Length > 0)
            {
                SeeThroughGroups.Add(parts);
            }
        }

        public static float TileMeters(TownSurface surface)
        {
            switch (surface)
            {
                case TownSurface.Brick:
                case TownSurface.Sandstone:
                    return 1.2f;
                case TownSurface.Grass:
                    return 6f;
                case TownSurface.Asphalt:
                    return 4f;
                default:
                    return 1f;
            }
        }

        public Transform Group(Transform parent, string name, Vector3 localPosition, float yawDegrees = 0f)
        {
            var group = new GameObject(name).transform;
            group.SetParent(parent, false);
            group.localPosition = localPosition;
            group.localRotation = Quaternion.Euler(0f, yawDegrees, 0f);
            return group;
        }

        public GameObject Box(Transform parent, string name, Vector3 center, Vector3 size, Color color, bool solid = true)
        {
            return Shape(parent, PrimitiveType.Cube, name, center, size, color, solid);
        }

        public GameObject Shape(
            Transform parent,
            PrimitiveType shape,
            string name,
            Vector3 center,
            Vector3 scale,
            Color color,
            bool solid,
            Vector3 eulerDegrees = default
        )
        {
            GameObject part = GameObject.CreatePrimitive(shape);
            part.name = name;
            part.transform.SetParent(parent, false);
            part.transform.localPosition = center;
            part.transform.localRotation = Quaternion.Euler(eulerDegrees);
            part.transform.localScale = scale;
            part.GetComponent<Renderer>().sharedMaterial = PlaceholderDollBuilder.MatteMaterial(color, matteBaseMaterial);
            if (!solid)
            {
                Object.Destroy(part.GetComponent<Collider>());
            }

            return part;
        }

        /// <summary>무늬 면 상자. 크기를 메시에 넣고(스케일 1) 면마다 미터 단위 UV를 준다.</summary>
        public GameObject SurfaceBox(
            Transform parent,
            string name,
            Vector3 center,
            Vector3 size,
            TownSurface surface,
            bool solid = true,
            Vector3 eulerDegrees = default
        )
        {
            var part = new GameObject(name, typeof(MeshFilter), typeof(MeshRenderer));
            part.transform.SetParent(parent, false);
            part.transform.localPosition = center;
            part.transform.localRotation = Quaternion.Euler(eulerDegrees);
            part.GetComponent<MeshFilter>().sharedMesh = BoxMesh(size, TileMeters(surface));
            part.GetComponent<MeshRenderer>().sharedMaterial = SurfaceMaterial(surface);
            if (solid)
            {
                part.AddComponent<BoxCollider>().size = size;
            }

            return part;
        }

        /// <summary>글자판. 글자는 부모의 -Z 쪽(앞)에서 읽힌다. emMeters는 글자 한 줄의 대략 높이다.</summary>
        public TextMesh Sign(Transform parent, string text, Vector3 position, float emMeters, Color color, Vector3 eulerDegrees = default)
        {
            var signObject = new GameObject($"Sign_{text.Replace('\n', ' ')}");
            signObject.transform.SetParent(parent, false);
            signObject.transform.localPosition = position;
            signObject.transform.localRotation = Quaternion.Euler(eulerDegrees);
            var mesh = signObject.AddComponent<TextMesh>();
            mesh.text = text;
            mesh.font = signFont;
            mesh.fontSize = 64;
            mesh.fontStyle = FontStyle.Bold;
            mesh.characterSize = emMeters / 6.4f;
            mesh.lineSpacing = 0.85f;
            mesh.anchor = TextAnchor.MiddleCenter;
            mesh.alignment = TextAlignment.Center;
            mesh.color = color;
            signObject.GetComponent<MeshRenderer>().sharedMaterial = signFont.material;
            return mesh;
        }

        private Material SurfaceMaterial(TownSurface surface)
        {
            if (surfaceMaterials.TryGetValue(surface, out Material material))
            {
                return material;
            }

            material = new Material(matteBaseMaterial) { color = Color.white };
            material.SetColor("_BaseColor", Color.white);
            material.SetTexture("_BaseMap", SurfaceTexture(surface));
            material.SetFloat("_Smoothness", 0f);
            material.SetFloat("_Metallic", 0f);
            surfaceMaterials[surface] = material;
            return material;
        }

        private static Texture2D SurfaceTexture(TownSurface surface)
        {
            switch (surface)
            {
                case TownSurface.Brick:
                    return TownTextures.Bricks(TownPalette.Brick, TownPalette.Mortar, 8, 4, 11);
                case TownSurface.Sandstone:
                    return TownTextures.Bricks(TownPalette.Sandstone, TownPalette.SandstoneLine, 4, 2, 12);
                case TownSurface.Siding:
                    return TownTextures.Planks(TownPalette.HouseSiding, TownPalette.HouseSidingLine, 8, 13);
                case TownSurface.Pavers:
                    return TownTextures.Pavers(TownPalette.Sidewalk, TownPalette.SidewalkJoint, 15);
                case TownSurface.Asphalt:
                    return TownTextures.Speckle(TownPalette.Asphalt, 0.05f, 16);
                case TownSurface.Grass:
                    return TownTextures.Speckle(TownPalette.Grass, 0.06f, 17);
                default:
                    return TownTextures.Planks(TownPalette.FloorPlank, TownPalette.FloorPlankLine, 6, 18);
            }
        }

        // 면 6개, 꼭짓점 24개. 옆면의 v는 상자 바닥에서부터 잰 높이라, 바닥이 같은 상자끼리는 벽돌 줄이 맞는다.
        private static Mesh BoxMesh(Vector3 size, float tileMeters)
        {
            Vector3 half = size / 2f;
            var vertices = new List<Vector3>(24);
            var normals = new List<Vector3>(24);
            var uvs = new List<Vector2>(24);
            var triangles = new List<int>(36);

            // (바깥 방향, 면 위의 u 방향, v 방향)
            var faces = new[]
            {
                (Vector3.back, Vector3.right, Vector3.up),
                (Vector3.forward, Vector3.left, Vector3.up),
                (Vector3.right, Vector3.forward, Vector3.up),
                (Vector3.left, Vector3.back, Vector3.up),
                (Vector3.up, Vector3.right, Vector3.forward),
                (Vector3.down, Vector3.left, Vector3.forward),
            };

            foreach ((Vector3 normal, Vector3 uAxis, Vector3 vAxis) in faces)
            {
                Vector3 center = Vector3.Scale(normal, half);
                float uHalf = Mathf.Abs(Vector3.Dot(half, uAxis));
                float vHalf = Mathf.Abs(Vector3.Dot(half, vAxis));
                int first = vertices.Count;
                foreach (Vector2 corner in new[] { new Vector2(-1f, -1f), new Vector2(1f, -1f), new Vector2(1f, 1f), new Vector2(-1f, 1f) })
                {
                    vertices.Add(center + uAxis * (corner.x * uHalf) + vAxis * (corner.y * vHalf));
                    normals.Add(normal);
                    uvs.Add(new Vector2((corner.x + 1f) * uHalf, (corner.y + 1f) * vHalf) / tileMeters);
                }

                // 앞면이 바깥을 보게 감는 방향을 고른다
                bool facesOut = Vector3.Dot(Vector3.Cross(vertices[first + 1] - vertices[first], vertices[first + 2] - vertices[first]), normal) > 0f;
                triangles.AddRange(
                    facesOut
                        ? new[] { first, first + 1, first + 2, first, first + 2, first + 3 }
                        : new[] { first, first + 2, first + 1, first, first + 3, first + 2 }
                );
            }

            var mesh = new Mesh { name = $"Box{size}" };
            mesh.SetVertices(vertices);
            mesh.SetNormals(normals);
            mesh.SetUVs(0, uvs);
            mesh.SetTriangles(triangles, 0);
            mesh.RecalculateBounds();
            return mesh;
        }
    }
}
