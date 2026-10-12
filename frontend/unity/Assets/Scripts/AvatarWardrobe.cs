using System;
using UnityEngine;

namespace LanguageTown
{
    [Serializable] public class AvatarStyle
    {
        public string skin = "E3B994", hair = "504239", top = "D1885D", bottom = "596B70", hat = "none";
    }

    // The player's look. Stored in this browser only, like reports and the home layout.
    public static class AvatarWardrobe
    {
        public static readonly string[] Hats = { "none", "cap", "beanie", "sunhat" };
        private const string Key = "LanguageTown.Avatar.v1";

        public static AvatarStyle Load()
        {
            AvatarStyle style;
            try { style = JsonUtility.FromJson<AvatarStyle>(PlayerPrefs.GetString(Key, "")); } catch (Exception) { style = null; }
            style = style ?? new AvatarStyle();
            var fallback = new AvatarStyle();
            if (!Blocks.IsColor(style.skin)) style.skin = fallback.skin;
            if (!Blocks.IsColor(style.hair)) style.hair = fallback.hair;
            if (!Blocks.IsColor(style.top)) style.top = fallback.top;
            if (!Blocks.IsColor(style.bottom)) style.bottom = fallback.bottom;
            if (Array.IndexOf(Hats, style.hat) < 0) style.hat = "none";
            return style;
        }
        public static bool Save(AvatarStyle style)
        {
            try { PlayerPrefs.SetString(Key, JsonUtility.ToJson(style)); PlayerPrefs.Save(); return true; }
            catch (Exception) { return false; }
        }
        // value format: "part:value", e.g. "top:4F7A65" or "hat:cap".
        public static bool Set(AvatarStyle style, string value)
        {
            int split = value == null ? -1 : value.IndexOf(':');
            if (split < 0) return false;
            string part = value.Substring(0, split), choice = value.Substring(split + 1);
            if (part == "hat") { if (Array.IndexOf(Hats, choice) < 0) return false; style.hat = choice; return true; }
            if (!Blocks.IsColor(choice)) return false;
            choice = choice.ToUpperInvariant();
            switch (part)
            {
                case "skin": style.skin = choice; return true;
                case "hair": style.hair = choice; return true;
                case "top": style.top = choice; return true;
                case "bottom": style.bottom = choice; return true;
                default: return false;
            }
        }

        public static void Dress(Transform avatar, string name)
        {
            // Hats are built in the avatar's local space; people face local -Z, so brims sit on -Z.
            void Part(string hat, PrimitiveType type, Vector3 local, Vector3 scale, string color)
            {
                var parent = avatar.Find(name + " " + hat);
                if (parent == null)
                {
                    parent = new GameObject(name + " " + hat).transform;
                    parent.SetParent(avatar, false);
                }
                var piece = Blocks.Shape(type, name + " " + hat + " piece", avatar.TransformPoint(local), scale, color, false).transform;
                piece.rotation = avatar.rotation;
                piece.SetParent(parent, true);
            }
            Part("cap", PrimitiveType.Sphere, new Vector3(0, 2.15f, .02f), new Vector3(.56f, .3f, .52f), "3E5C8A");
            Part("cap", PrimitiveType.Cube, new Vector3(0, 2.1f, -.3f), new Vector3(.44f, .04f, .3f), "3E5C8A");
            Part("beanie", PrimitiveType.Sphere, new Vector3(0, 2.17f, .02f), new Vector3(.57f, .4f, .53f), "C27F5E");
            Part("beanie", PrimitiveType.Sphere, new Vector3(0, 2.4f, .02f), new Vector3(.13f, .13f, .13f), "F7F2E8");
            Part("sunhat", PrimitiveType.Cylinder, new Vector3(0, 2.13f, .02f), new Vector3(.95f, .015f, .95f), "D9C08A");
            Part("sunhat", PrimitiveType.Cylinder, new Vector3(0, 2.23f, .02f), new Vector3(.5f, .11f, .5f), "D9C08A");
            Part("sunhat", PrimitiveType.Cylinder, new Vector3(0, 2.16f, .02f), new Vector3(.52f, .03f, .52f), "8C5A8E");
        }
        public static void Apply(Transform avatar, string name, AvatarStyle style)
        {
            void Paint(string path, string color) { var part = avatar.Find(path); if (part != null) part.GetComponent<Renderer>().sharedMaterial = Blocks.MaterialOf(color); }
            Paint(name + " torso", style.top);
            Paint("Left arm/Left arm mesh", style.top); Paint("Right arm/Right arm mesh", style.top);
            Paint("Left leg/Left leg mesh", style.bottom); Paint("Right leg/Right leg mesh", style.bottom);
            Paint(name + " head", style.skin);
            Paint(name + " hair", style.hair);
            foreach (var hat in Hats)
            {
                var group = avatar.Find(name + " " + hat);
                if (group != null) group.gameObject.SetActive(style.hat == hat);
            }
        }
    }
}
