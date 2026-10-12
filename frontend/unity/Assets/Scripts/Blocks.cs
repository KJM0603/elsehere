using System.Collections.Generic;
using UnityEngine;

namespace LanguageTown
{
    // Primitive-based building blocks shared by the town, interiors, furniture and characters.
    public static class Blocks
    {
        public const int IgnoreRaycastLayer = 2;
        private static readonly Dictionary<string, Material> materials = new Dictionary<string, Material>();

        public static GameObject Box(string name, Vector3 p, Vector3 scale, string color, bool collision = true) { return Shape(PrimitiveType.Cube, name, p, scale, color, collision); }
        public static GameObject Cylinder(string name, Vector3 p, Vector3 scale, string color, bool collision = true) { return Shape(PrimitiveType.Cylinder, name, p, scale, color, collision); }
        public static GameObject Sphere(string name, Vector3 p, Vector3 scale, string color, bool collision = false) { return Shape(PrimitiveType.Sphere, name, p, scale, color, collision); }
        public static GameObject Glass(string name, Vector3 p, Vector3 scale, bool collision)
        {
            var go = Box(name, p, scale, "C9E1DE", collision);
            if (!materials.TryGetValue("glass", out var glass))
            {
                var shader = Resources.Load<Shader>("TownGlass");
                if (shader == null) shader = Shader.Find("Legacy Shaders/Transparent/Diffuse");
                glass = new Material(shader);
                glass.color = new Color(.78f, .91f, .88f, .22f);
                materials["glass"] = glass;
            }
            go.GetComponent<Renderer>().sharedMaterial = glass;
            return go;
        }
        public static GameObject Shape(PrimitiveType type, string name, Vector3 p, Vector3 scale, string color, bool collision)
        {
            var go = Object.Instantiate(Resources.Load<GameObject>("Primitives/" + type)); go.name = name; go.transform.position = p; go.transform.localScale = scale;
            go.GetComponent<Renderer>().sharedMaterial = MaterialOf(color);
            if (!collision)
            {
                var collider = go.GetComponent<Collider>();
                // Named things stay pointable by the centre dot; triggers never block movement or the camera.
                if (Lexicon.Find(name) != null) collider.isTrigger = true;
                else { collider.enabled = false; Object.Destroy(collider); }
            }
            return go;
        }
        public static Material MaterialOf(string color)
        {
            if (materials.TryGetValue(color, out var material)) return material;
            material = new Material(Resources.Load<GameObject>("Primitives/Cube").GetComponent<Renderer>().sharedMaterial);
            material.color = ColorOf(color);
            if (material.HasProperty("_Glossiness")) material.SetFloat("_Glossiness", .08f);
            materials[color] = material;
            return material;
        }
        public static GameObject Label(string text, Vector3 p, float size, string color, float yaw = 0)
        {
            var label = Object.Instantiate(Resources.Load<GameObject>("Primitives/Label")).GetComponent<TextMesh>(); label.text = text; label.fontSize = 64;
            label.characterSize = size; label.anchor = TextAnchor.MiddleCenter; label.color = ColorOf(color);
            label.transform.SetPositionAndRotation(p, Quaternion.Euler(0, yaw, 0));
            return label.gameObject;
        }
        public static Transform Person(Vector3 p, string name, string color, bool apron = true)
        {
            var root = new GameObject(name).transform; root.position = p;
            Shape(PrimitiveType.Cube, name + " torso", p + Vector3.up * 1.24f, new Vector3(.65f, .8f, .36f), color, false).transform.SetParent(root, true);
            Shape(PrimitiveType.Sphere, name + " head", p + Vector3.up * 1.91f, new Vector3(.49f, .52f, .46f), "E3B994", false).transform.SetParent(root, true);
            Shape(PrimitiveType.Sphere, name + " hair", p + new Vector3(0, 2.12f, .04f), new Vector3(.52f, .23f, .48f), "504239", false).transform.SetParent(root, true);
            Shape(PrimitiveType.Sphere, name + " left eye", p + new Vector3(-.1f, 1.88f, -.25f), Vector3.one * .06f, "362E29", false).transform.SetParent(root, true);
            Shape(PrimitiveType.Sphere, name + " right eye", p + new Vector3(.1f, 1.88f, -.25f), Vector3.one * .06f, "362E29", false).transform.SetParent(root, true);
            Limb(root, "Left arm", new Vector3(-.43f, 1.55f, 0), new Vector3(0, -.29f, 0), new Vector3(.18f, .35f, .18f), color);
            Limb(root, "Right arm", new Vector3(.43f, 1.55f, 0), new Vector3(0, -.29f, 0), new Vector3(.18f, .35f, .18f), color);
            Limb(root, "Left leg", new Vector3(-.19f, .82f, 0), new Vector3(0, -.35f, 0), new Vector3(.22f, .4f, .23f), "596B70");
            Limb(root, "Right leg", new Vector3(.19f, .82f, 0), new Vector3(0, -.35f, 0), new Vector3(.22f, .4f, .23f), "596B70");
            if (apron) Box(name + " apron", p + new Vector3(0, .95f, -.26f), new Vector3(.4f, .65f, .06f), "EBD7B7", false).transform.SetParent(root, true);
            return root;
        }
        private static void Limb(Transform root, string name, Vector3 pivot, Vector3 offset, Vector3 scale, string color)
        {
            var joint = new GameObject(name).transform; joint.SetParent(root, false); joint.localPosition = pivot;
            var mesh = Shape(PrimitiveType.Capsule, name + " mesh", root.position + pivot + offset, scale, color, false).transform;
            mesh.SetParent(joint, true);
        }
        // People face their local -Z, so +90 on X swings a leg forward into a seated pose.
        public static void Walk(Transform actor, float angle)
        {
            actor.Find("Left leg").localRotation = Quaternion.Euler(angle, 0, 0);
            actor.Find("Right leg").localRotation = Quaternion.Euler(-angle, 0, 0);
            actor.Find("Left arm").localRotation = Quaternion.Euler(-angle * .65f, 0, 0);
            actor.Find("Right arm").localRotation = Quaternion.Euler(angle * .65f, 0, 0);
        }
        public static void Sit(Transform actor)
        {
            actor.Find("Left leg").localRotation = actor.Find("Right leg").localRotation = Quaternion.Euler(90, 0, 0);
            actor.Find("Left arm").localRotation = actor.Find("Right arm").localRotation = Quaternion.Euler(28, 0, 0);
        }
        public static void SetLayer(Transform root, int layer)
        {
            root.gameObject.layer = layer;
            foreach (Transform child in root) SetLayer(child, layer);
        }
        public static Color ColorOf(string value) { ColorUtility.TryParseHtmlString("#" + value, out var color); return color; }
        public static bool IsColor(string value) { return value != null && value.Length == 6 && System.Text.RegularExpressions.Regex.IsMatch(value, "^[0-9A-Fa-f]{6}$"); }
    }
}
