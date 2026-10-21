using UnityEngine;

namespace A305.World
{
    /// <summary>
    /// 벽돌·보도블록·아스팔트 같은 반복 무늬를 실행할 때 그린다(텍스처 에셋을 따로 두지 않음).
    /// 한 장이 한 칸(<see cref="TownKit.SurfaceBox"/>의 tileMeters)을 덮고, 끝이 이어지게 그린다.
    /// </summary>
    public static class TownTextures
    {
        private const int Size = 256;

        /// <summary>벽돌: 줄마다 반 장씩 어긋나게, 장마다 색을 살짝 다르게.</summary>
        public static Texture2D Bricks(Color brick, Color mortar, int rows, int bricksPerRow, int seed)
        {
            var random = new System.Random(seed);
            int rowHeight = Size / rows;
            int brickWidth = Size / bricksPerRow;
            var shades = new float[rows, bricksPerRow];
            for (int row = 0; row < rows; row++)
            {
                for (int column = 0; column < bricksPerRow; column++)
                {
                    shades[row, column] = 0.9f + (float)random.NextDouble() * 0.14f;
                }
            }

            return Paint(seed, 0.025f, (x, y) =>
            {
                int row = y / rowHeight;
                int shifted = (x + (row % 2) * brickWidth / 2) % Size;
                bool joint = y % rowHeight < 3 || shifted % brickWidth < 3;
                return joint ? mortar : brick * shades[row, shifted / brickWidth];
            });
        }

        /// <summary>정사각 보도블록 2×2.</summary>
        public static Texture2D Pavers(Color stone, Color joint, int seed)
        {
            var random = new System.Random(seed);
            var shades = new float[2, 2];
            for (int i = 0; i < 4; i++)
            {
                shades[i / 2, i % 2] = 0.96f + (float)random.NextDouble() * 0.05f;
            }

            int cell = Size / 2;
            return Paint(seed, 0.015f, (x, y) =>
                x % cell < 3 || y % cell < 3 ? joint : stone * shades[y / cell, x / cell]);
        }

        /// <summary>가로 판자(바닥·외벽 사이딩): 줄마다 색을 조금 바꾸고 아래에 그림자 선.</summary>
        public static Texture2D Planks(Color plank, Color line, int rows, int seed)
        {
            var random = new System.Random(seed);
            int rowHeight = Size / rows;
            var shades = new float[rows];
            for (int row = 0; row < rows; row++)
            {
                shades[row] = 0.94f + (float)random.NextDouble() * 0.08f;
            }

            return Paint(seed, 0.02f, (x, y) => y % rowHeight < 3 ? line : plank * shades[y / rowHeight]);
        }

        /// <summary>점무늬 잡음만 있는 면(아스팔트·잔디). 큰 얼룩을 섞어 단조롭지 않게.</summary>
        public static Texture2D Speckle(Color baseColor, float amount, int seed)
        {
            var random = new System.Random(seed + 7);
            const int grid = 8;
            var blotches = new float[grid, grid];
            for (int i = 0; i < grid * grid; i++)
            {
                blotches[i / grid, i % grid] = (float)random.NextDouble() - 0.5f;
            }

            int cell = Size / grid;
            return Paint(seed, amount, (x, y) =>
            {
                // 이웃 칸과 부드럽게 섞은 얼룩 (끝이 이어지게 칸 번호를 감는다)
                float fx = (float)(x % cell) / cell;
                float fy = (float)(y % cell) / cell;
                int cx = x / cell;
                int cy = y / cell;
                float top = Mathf.Lerp(blotches[cy, cx], blotches[cy, (cx + 1) % grid], fx);
                float bottom = Mathf.Lerp(blotches[(cy + 1) % grid, cx], blotches[(cy + 1) % grid, (cx + 1) % grid], fx);
                return baseColor * (1f + Mathf.Lerp(top, bottom, fy) * amount * 2.5f);
            });
        }

        private static Texture2D Paint(int seed, float noise, System.Func<int, int, Color> pixelAt)
        {
            var random = new System.Random(seed * 31 + 1);
            var pixels = new Color32[Size * Size];
            for (int y = 0; y < Size; y++)
            {
                for (int x = 0; x < Size; x++)
                {
                    Color color = pixelAt(x, y) * (1f + ((float)random.NextDouble() - 0.5f) * 2f * noise);
                    color.a = 1f;
                    pixels[y * Size + x] = color;
                }
            }

            var texture = new Texture2D(Size, Size, TextureFormat.RGBA32, true)
            {
                wrapMode = TextureWrapMode.Repeat,
                filterMode = FilterMode.Trilinear,
                anisoLevel = 4,
            };
            texture.SetPixels32(pixels);
            texture.Apply(true, true);
            return texture;
        }
    }
}
