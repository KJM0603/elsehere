using System;
using System.Collections.Generic;
using UnityEngine;

namespace LanguageTown
{
    [Serializable] public class DecorItem { public string type; public float x, z; public int rot; }
    [Serializable] public class HomeLayout
    {
        public List<DecorItem> items = new List<DecorItem>();
        public string wall = "E7D9C6", floor = "B98F6A";
    }

    // Furniture placement for My Home. The layout is stored in this browser only.
    public sealed class HomeDecor
    {
        public static readonly string[] Types = { "bed", "sofa", "armchair", "table", "chair", "lamp", "plant", "bookshelf", "rug", "tv" };
        private const string Key = "LanguageTown.Home.v1";
        private const int MaxItems = 30;
        public HomeLayout Layout { get; private set; }
        public string Error { get; private set; } = "";
        public string Holding { get { return held == null ? "" : Layout.items[heldIndex].type; } }
        private readonly Place home;
        private readonly List<Transform> roots = new List<Transform>();
        private Transform held;
        private int heldIndex = -1;
        private bool heldIsNew;
        private DecorItem heldOriginal;

        public HomeDecor(Place home)
        {
            this.home = home;
            try { Layout = JsonUtility.FromJson<HomeLayout>(PlayerPrefs.GetString(Key, "")); } catch (Exception) { Layout = null; }
            if (Layout == null || Layout.items == null) Layout = Default();
            Layout.items.RemoveAll(item => item == null || Array.IndexOf(Types, item.type) < 0);
            if (!Blocks.IsColor(Layout.wall)) Layout.wall = "E7D9C6";
            if (!Blocks.IsColor(Layout.floor)) Layout.floor = "B98F6A";
            foreach (var item in Layout.items) { var p = Clamp(item.x, item.z, home.Width, home.Depth); item.x = p.x; item.z = p.y; roots.Add(Build(item)); }
            Paint();
        }
        public static HomeLayout Default()
        {
            var layout = new HomeLayout();
            layout.items.Add(new DecorItem { type = "bed", x = -3.6f, z = 3.3f, rot = 0 });
            layout.items.Add(new DecorItem { type = "rug", x = 0, z = .6f, rot = 0 });
            layout.items.Add(new DecorItem { type = "sofa", x = 0, z = -.6f, rot = 2 });
            layout.items.Add(new DecorItem { type = "table", x = 0, z = .9f, rot = 0 });
            layout.items.Add(new DecorItem { type = "tv", x = 0, z = 4.3f, rot = 0 });
            layout.items.Add(new DecorItem { type = "plant", x = 4.6f, z = 4.2f, rot = 0 });
            layout.items.Add(new DecorItem { type = "lamp", x = -1.6f, z = -1.2f, rot = 0 });
            layout.items.Add(new DecorItem { type = "bookshelf", x = 2.4f, z = 4.55f, rot = 0 });
            return layout;
        }
        // Keep furniture on a 25 cm grid and away from the walls.
        public static Vector2 Clamp(float x, float z, float width, float depth)
        {
            float hx = width / 2 - .7f, hz = depth / 2 - .7f;
            return new Vector2(Mathf.Clamp(Mathf.Round(x * 4) / 4, -hx, hx), Mathf.Clamp(Mathf.Round(z * 4) / 4, -hz, hz));
        }

        public bool Add(string type)
        {
            if (Array.IndexOf(Types, type) < 0) return false;
            Cancel();
            if (Layout.items.Count >= MaxItems) { Error = "가구는 최대 " + MaxItems + "개까지 놓을 수 있어요."; return false; }
            var item = new DecorItem { type = type };
            Layout.items.Add(item); roots.Add(Build(item));
            Hold(Layout.items.Count - 1, true);
            return true;
        }
        public bool Pick(Transform hit)
        {
            if (held != null || hit == null) return false;
            for (int i = 0; i < roots.Count; i++)
                if (hit.IsChildOf(roots[i])) { Hold(i, false); return true; }
            return false;
        }
        public void Aim(Ray ray)
        {
            if (held == null || Mathf.Abs(ray.direction.y) < .01f) return;
            float distance = (home.Origin.y - ray.origin.y) / ray.direction.y;
            if (distance <= 0 || distance > 25) return;
            Vector3 point = ray.origin + ray.direction * distance - home.Origin;
            var p = Clamp(point.x, point.z, home.Width, home.Depth);
            var item = Layout.items[heldIndex]; item.x = p.x; item.z = p.y;
            Pose(held, item);
        }
        public void Rotate()
        {
            if (held == null) return;
            var item = Layout.items[heldIndex]; item.rot = (item.rot + 1) % 4; Pose(held, item);
        }
        public void Place()
        {
            if (held == null) return;
            SetSolid(held, true); held = null; heldIndex = -1; heldOriginal = null; Save();
        }
        public void Delete()
        {
            if (held == null) return;
            if (Application.isPlaying) UnityEngine.Object.Destroy(held.gameObject);
            else UnityEngine.Object.DestroyImmediate(held.gameObject); // editor checks run outside play mode
            Layout.items.RemoveAt(heldIndex); roots.RemoveAt(heldIndex);
            held = null; heldIndex = -1; heldOriginal = null; Save();
        }
        public void Cancel()
        {
            if (held == null) return;
            if (heldIsNew) { Delete(); return; }
            var item = Layout.items[heldIndex]; item.x = heldOriginal.x; item.z = heldOriginal.z; item.rot = heldOriginal.rot;
            Pose(held, item); Place();
        }
        public void SetWall(string color) { if (Blocks.IsColor(color)) { Layout.wall = color.ToUpperInvariant(); Paint(); Save(); } }
        public void SetFloor(string color) { if (Blocks.IsColor(color)) { Layout.floor = color.ToUpperInvariant(); Paint(); Save(); } }

        public IEnumerable<Seat> Seats()
        {
            for (int i = 0; i < Layout.items.Count; i++)
            {
                if (roots[i] == held) continue;
                var item = Layout.items[i];
                float top = item.type == "sofa" ? .44f : item.type == "armchair" ? .42f : item.type == "chair" ? .49f : -1;
                if (top < 0) continue;
                // Seats face their local -Z; the backrest is on +Z.
                Vector3 p = roots[i].TransformPoint(new Vector3(0, top, -.05f));
                yield return new Seat(p, item.rot * 90 + 180, "Home", item.type == "chair" ? "Chair" : item.type == "sofa" ? "Sofa" : "Armchair");
            }
        }

        private void Hold(int index, bool isNew)
        {
            held = roots[index]; heldIndex = index; heldIsNew = isNew;
            var item = Layout.items[index];
            heldOriginal = new DecorItem { type = item.type, x = item.x, z = item.z, rot = item.rot };
            SetSolid(held, false);
        }
        private void Save()
        {
            try { PlayerPrefs.SetString(Key, JsonUtility.ToJson(Layout)); PlayerPrefs.Save(); Error = ""; }
            catch (Exception) { Error = "브라우저 저장소를 쓸 수 없어 이번 방문에서만 꾸민 방이 유지돼요."; }
        }
        private void Paint()
        {
            foreach (var wall in home.Walls) wall.sharedMaterial = Blocks.MaterialOf(Layout.wall);
            home.Floor.sharedMaterial = Blocks.MaterialOf(Layout.floor);
        }
        private void Pose(Transform root, DecorItem item)
        {
            root.SetPositionAndRotation(home.Origin + new Vector3(item.x, 0, item.z), Quaternion.Euler(0, item.rot * 90, 0));
        }
        // A held item must not block the player or the centre-dot ray that aims it.
        private static void SetSolid(Transform root, bool solid)
        {
            foreach (var collider in root.GetComponentsInChildren<Collider>(true)) collider.enabled = solid;
            Blocks.SetLayer(root, solid ? 0 : Blocks.IgnoreRaycastLayer);
        }

        private Transform Build(DecorItem item)
        {
            var root = new GameObject("Decor " + item.type).transform;
            root.position = home.Origin;
            void Part(PrimitiveType type, string name, Vector3 local, Vector3 scale, string color, bool solid = true)
            { Blocks.Shape(type, "Home " + name, home.Origin + local, scale, color, solid).transform.SetParent(root, true); }
            switch (item.type)
            {
                case "bed":
                    Part(PrimitiveType.Cube, "bed frame", new Vector3(0, .25f, 0), new Vector3(1.5f, .4f, 2.1f), "8E6B50");
                    Part(PrimitiveType.Cube, "bed blanket", new Vector3(0, .5f, -.2f), new Vector3(1.45f, .14f, 1.55f), "9DB8C9", false);
                    Part(PrimitiveType.Cube, "bed pillow", new Vector3(0, .55f, .72f), new Vector3(1.1f, .16f, .4f), "F7F2E8", false);
                    Part(PrimitiveType.Cube, "bed headboard", new Vector3(0, .65f, 1.02f), new Vector3(1.55f, .9f, .1f), "7A5B45");
                    break;
                case "sofa":
                    Part(PrimitiveType.Cube, "sofa base", new Vector3(0, .22f, 0), new Vector3(1.9f, .42f, .85f), "6F8F7E");
                    Part(PrimitiveType.Cube, "sofa back", new Vector3(0, .62f, .33f), new Vector3(1.9f, .55f, .2f), "6F8F7E");
                    foreach (float side in new[] { -1f, 1f })
                        Part(PrimitiveType.Cube, "sofa arm", new Vector3(side * .88f, .5f, 0), new Vector3(.16f, .3f, .85f), "5F7E6E");
                    Part(PrimitiveType.Cube, "sofa cushion", new Vector3(-.42f, .47f, -.05f), new Vector3(.78f, .08f, .62f), "83A392", false);
                    Part(PrimitiveType.Cube, "sofa cushion", new Vector3(.42f, .47f, -.05f), new Vector3(.78f, .08f, .62f), "83A392", false);
                    break;
                case "armchair":
                    Part(PrimitiveType.Cube, "armchair base", new Vector3(0, .21f, 0), new Vector3(.9f, .42f, .85f), "C27F5E");
                    Part(PrimitiveType.Cube, "armchair back", new Vector3(0, .65f, .34f), new Vector3(.9f, .5f, .18f), "C27F5E");
                    foreach (float side in new[] { -1f, 1f })
                        Part(PrimitiveType.Cube, "armchair arm", new Vector3(side * .38f, .53f, 0), new Vector3(.14f, .25f, .85f), "A86A4F");
                    break;
                case "table":
                    Part(PrimitiveType.Cube, "table top", new Vector3(0, .45f, 0), new Vector3(1.2f, .07f, .7f), "D9C3A0");
                    foreach (float x in new[] { -.52f, .52f })
                        foreach (float z in new[] { -.28f, .28f })
                            Part(PrimitiveType.Cube, "table leg", new Vector3(x, .21f, z), new Vector3(.06f, .42f, .06f), "8E6B50");
                    break;
                case "chair":
                    Part(PrimitiveType.Cube, "chair seat", new Vector3(0, .45f, 0), new Vector3(.5f, .08f, .5f), "8E6B50");
                    Part(PrimitiveType.Cube, "chair back", new Vector3(0, .74f, .22f), new Vector3(.5f, .5f, .06f), "8E6B50");
                    foreach (float x in new[] { -.21f, .21f })
                        foreach (float z in new[] { -.21f, .21f })
                            Part(PrimitiveType.Cube, "chair leg", new Vector3(x, .21f, z), new Vector3(.05f, .42f, .05f), "6E5240", false);
                    break;
                case "lamp":
                    Part(PrimitiveType.Cylinder, "floor lamp base", new Vector3(0, .03f, 0), new Vector3(.4f, .03f, .4f), "52635C");
                    Part(PrimitiveType.Cylinder, "floor lamp pole", new Vector3(0, .8f, 0), new Vector3(.05f, .78f, .05f), "52635C");
                    Part(PrimitiveType.Cylinder, "floor lamp shade", new Vector3(0, 1.62f, 0), new Vector3(.45f, .18f, .45f), "F5DFB0", false);
                    break;
                case "plant":
                    Part(PrimitiveType.Cylinder, "plant pot", new Vector3(0, .25f, 0), new Vector3(.45f, .25f, .45f), "B48168");
                    Part(PrimitiveType.Sphere, "plant leaves", new Vector3(0, .85f, 0), new Vector3(.7f, .85f, .7f), "6F9068", false);
                    break;
                case "bookshelf":
                    Part(PrimitiveType.Cube, "bookshelf", new Vector3(0, .9f, 0), new Vector3(1.2f, 1.8f, .35f), "8E6B50");
                    string[] covers = { "C27F5E", "4F7A65", "3E5C8A", "C9A44C" };
                    for (int shelf = 0; shelf < 3; shelf++)
                        for (int i = 0; i < 4; i++)
                            Part(PrimitiveType.Cube, "bookshelf book", new Vector3(-.4f + i * .26f, .45f + shelf * .5f, -.19f), new Vector3(.16f, .32f, .04f), covers[(i + shelf) % 4], false);
                    break;
                case "rug":
                    Part(PrimitiveType.Cube, "rug", new Vector3(0, .015f, 0), new Vector3(2.6f, .02f, 1.8f), "C9A0A0", false);
                    Part(PrimitiveType.Cube, "rug", new Vector3(0, .02f, 0), new Vector3(2.2f, .02f, 1.4f), "E0C4B8", false);
                    break;
                case "tv":
                    Part(PrimitiveType.Cube, "TV stand", new Vector3(0, .25f, 0), new Vector3(1.4f, .5f, .45f), "6E5240");
                    Part(PrimitiveType.Cube, "TV screen", new Vector3(0, .95f, .05f), new Vector3(1.3f, .75f, .06f), "2F3438");
                    break;
            }
            Pose(root, item);
            return root;
        }
    }
}
