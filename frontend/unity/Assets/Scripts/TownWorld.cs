using UnityEngine;

namespace LanguageTown
{
    public sealed class TownWorld
    {
        public Camera Camera { get; private set; }
        public CharacterController Player { get; private set; }
        public bool FirstPerson { get; private set; }
        public bool Locked { get; set; }
        public string Nearby { get; private set; } = "";
        private Transform avatar;
        private float yaw, pitch = 12, fall;
        private bool previousView;
        private readonly Vector3[] stops = { new Vector3(-10, 0, 8), new Vector3(10, 0, 8), new Vector3(0, 0, 25), new Vector3(-15, 0, -7) };
        private readonly string[] names = { "Cafe", "Restaurant", "Airport", "Home" };

        public void Create()
        {
            RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Flat;
            RenderSettings.ambientLight = new Color(.52f, .57f, .60f);
            RenderSettings.fog = true; RenderSettings.fogColor = new Color(.80f, .87f, .90f);
            RenderSettings.fogMode = FogMode.Linear; RenderSettings.fogStartDistance = 45; RenderSettings.fogEndDistance = 100;
            var sun = new GameObject("Afternoon sun").AddComponent<Light>(); sun.type = LightType.Directional;
            sun.intensity = .85f; sun.transform.rotation = Quaternion.Euler(48, -32, 0); sun.shadows = LightShadows.None;
            Box("Ground", new Vector3(0, -.3f, 8), new Vector3(70, .5f, 70), "D8DDCE");
            Box("Promenade", new Vector3(0, -.015f, 4), new Vector3(7, .12f, 48), "E8DCC4");
            Box("Crosswalk", new Vector3(0, .03f, 3), new Vector3(36, .12f, 5), "E8DCC4");
            for (int i = -3; i <= 5; i++)
            {
                Box("Path tile", new Vector3(0, .065f, i * 4), new Vector3(6.8f, .03f, .08f), "C7BFAE", false);
                if (i % 2 == 0) { Tree(new Vector3(-4.7f, 0, i * 4)); Tree(new Vector3(4.7f, 0, i * 4)); }
            }
            Building(stops[0], "WILLOW CAFE", "8BAF9C");
            Building(stops[1], "OLIVE KITCHEN", "CB957B");
            Building(stops[2], "DEPARTURES", "8DAEC2");
            Building(stops[3], "YOUR HOME", "AAA0BB");
            Building(new Vector3(15, 0, -9), "BANK · SOON", "BCC3BE");
            Building(new Vector3(16, 0, 24), "HOSPITAL · SOON", "C7C5BA");
            for (int i = 0; i < 3; i++)
            {
                var p = stops[i];
                Box("Service counter", p + new Vector3(0, .65f, 1.5f), new Vector3(4, 1.3f, .8f), "B28D68");
                Npc(p + new Vector3(0, 0, 2.5f), i == 0 ? "MIA" : i == 1 ? "LEO" : "SAM", i == 0 ? "537965" : i == 1 ? "BF795E" : "53778D");
                for (int j = -1; j <= 1; j += 2)
                {
                    Cylinder("Table", p + new Vector3(j * 3, .75f, -1), new Vector3(1.1f, .08f, 1.1f), "B9956B");
                    Box("Table leg", p + new Vector3(j * 3, .35f, -1), new Vector3(.12f, .7f, .12f), "6E746C");
                    Box("Chair", p + new Vector3(j * 3, .4f, -2), new Vector3(.65f, .15f, .65f), "7A947F");
                }
            }
            var player = new GameObject("Player"); player.transform.position = new Vector3(0, .3f, -10);
            Player = player.AddComponent<CharacterController>(); Player.height = 1.8f; Player.radius = .32f; Player.center = new Vector3(0, .9f, 0); Player.stepOffset = .3f;
            avatar = Shape(PrimitiveType.Capsule, "Player avatar", new Vector3(0, 1, 0), new Vector3(.55f, .8f, .55f), "D1885D", false).transform;
            avatar.SetParent(player.transform, false);
            Camera = new GameObject("Player Camera").AddComponent<Camera>(); Camera.tag = "MainCamera";
            Camera.nearClipPlane = .08f; Camera.farClipPlane = 110; Camera.fieldOfView = 62;
            Camera.clearFlags = CameraClearFlags.SolidColor; Camera.backgroundColor = new Color(.8f, .87f, .9f);
            Camera.gameObject.AddComponent<AudioListener>();
            UpdateCamera();
        }

        public void Tick(bool inputEnabled)
        {
            if (inputEnabled && !Locked)
            {
                if (Input.GetKeyDown(KeyCode.V)) FirstPerson = !FirstPerson;
                if (Input.GetMouseButton(1))
                { yaw += Input.GetAxis("Mouse X") * 2.5f; pitch = Mathf.Clamp(pitch - Input.GetAxis("Mouse Y") * 2, -30, 65); }
                var direction = Quaternion.Euler(0, yaw, 0) * new Vector3(Input.GetAxisRaw("Horizontal"), 0, Input.GetAxisRaw("Vertical")).normalized;
                fall = Player.isGrounded ? -2 : fall + Physics.gravity.y * Time.deltaTime;
                Player.Move((direction * 4.2f + Vector3.up * fall) * Time.deltaTime);
                Player.transform.rotation = Quaternion.Euler(0, yaw, 0);
            }
            Nearby = "";
            for (int i = 0; i < stops.Length; i++)
                if (Vector3.Distance(Player.transform.position, stops[i]) < 5) Nearby = names[i];
            UpdateCamera();
        }
        public void Travel(string destination)
        {
            int i = System.Array.IndexOf(names, destination); if (i < 0 || Locked) return;
            Player.enabled = false; Player.transform.position = stops[i] + new Vector3(0, .25f, -2);
            Player.enabled = true; yaw = 0; pitch = 10; fall = 0;
        }
        public void ConversationView(bool active)
        {
            if (active) { previousView = FirstPerson; FirstPerson = true; yaw = 0; pitch = 3; }
            else FirstPerson = previousView;
            Locked = active; UpdateCamera();
        }
        private void UpdateCamera()
        {
            avatar.gameObject.SetActive(!FirstPerson);
            Vector3 head = Player.transform.position + Vector3.up * 1.65f;
            Quaternion rotation = Quaternion.Euler(pitch, yaw, 0);
            Vector3 target = FirstPerson ? head : head - rotation * Vector3.forward * 4.2f + Vector3.up * .35f;
            if (!FirstPerson && Physics.Linecast(head, target, out var hit)) target = hit.point + hit.normal * .2f;
            Camera.transform.SetPositionAndRotation(target, rotation);
        }
        private static void Building(Vector3 p, string name, string color)
        {
            Box(name + " floor", p, new Vector3(9, .15f, 8), "F5EBD9");
            Box(name + " rear", p + new Vector3(0, 2, 4), new Vector3(9, 4, .3f), color);
            Box(name + " side", p + new Vector3(-4.5f, 2, 0), new Vector3(.3f, 4, 8), color);
            Box(name + " side", p + new Vector3(4.5f, 2, 0), new Vector3(.3f, 4, 8), color);
            Box(name + " lintel", p + new Vector3(0, 3.4f, -4), new Vector3(9.5f, .95f, .5f), color);
            Box(name + " awning", p + new Vector3(0, 2.85f, -4.4f), new Vector3(9.5f, .12f, 1.4f), "E8D6B3");
            Label(name, p + new Vector3(0, 3.4f, -4.28f), .055f, "FFFFFF");
            Box("Window", p + new Vector3(-2.8f, 2, 3.8f), new Vector3(2, 1.5f, .1f), "BAD4D4", false);
            Box("Window", p + new Vector3(2.8f, 2, 3.8f), new Vector3(2, 1.5f, .1f), "BAD4D4", false);
        }
        private static void Npc(Vector3 p, string name, string color)
        {
            Shape(PrimitiveType.Capsule, name + " body", p + Vector3.up * .9f, new Vector3(.6f, .75f, .5f), color, false);
            Shape(PrimitiveType.Sphere, name + " head", p + Vector3.up * 1.85f, Vector3.one * .53f, "E3B994", false);
            Shape(PrimitiveType.Sphere, name + " hair", p + new Vector3(0, 2.03f, .03f), new Vector3(.55f, .25f, .52f), "504239", false);
            Shape(PrimitiveType.Sphere, name + " left eye", p + new Vector3(-.1f, 1.88f, -.25f), Vector3.one * .06f, "362E29", false);
            Shape(PrimitiveType.Sphere, name + " right eye", p + new Vector3(.1f, 1.88f, -.25f), Vector3.one * .06f, "362E29", false);
            Shape(PrimitiveType.Capsule, name + " left arm", p + new Vector3(-.4f, 1.05f, 0), new Vector3(.18f, .35f, .18f), color, false);
            Shape(PrimitiveType.Capsule, name + " right arm", p + new Vector3(.4f, 1.05f, 0), new Vector3(.18f, .35f, .18f), color, false);
            Box(name + " apron", p + new Vector3(0, .95f, -.26f), new Vector3(.4f, .65f, .06f), "EBD7B7", false);
            Label(name, p + Vector3.up * 2.5f, .04f, "344D42");
        }
        private static void Tree(Vector3 p)
        {
            Cylinder("Trunk", p + Vector3.up * 1.2f, new Vector3(.2f, 1.2f, .2f), "957C5C");
            Shape(PrimitiveType.Sphere, "Tree canopy", p + Vector3.up * 3, new Vector3(2.4f, 2.8f, 2.4f), "86A27A", false);
        }
        private static void Label(string text, Vector3 p, float size, string color)
        {
            var label = Object.Instantiate(Resources.Load<GameObject>("Primitives/Label")).GetComponent<TextMesh>(); label.text = text; label.fontSize = 64;
            label.characterSize = size; label.anchor = TextAnchor.MiddleCenter; label.color = ColorOf(color); label.transform.position = p;
        }
        private static GameObject Box(string name, Vector3 p, Vector3 scale, string color, bool collision = true) { return Shape(PrimitiveType.Cube, name, p, scale, color, collision); }
        private static GameObject Cylinder(string name, Vector3 p, Vector3 scale, string color) { return Shape(PrimitiveType.Cylinder, name, p, scale, color, true); }
        private static GameObject Shape(PrimitiveType type, string name, Vector3 p, Vector3 scale, string color, bool collision)
        {
            var go = Object.Instantiate(Resources.Load<GameObject>("Primitives/" + type)); go.name = name; go.transform.position = p; go.transform.localScale = scale;
            var material = new Material(go.GetComponent<Renderer>().sharedMaterial); material.color = ColorOf(color); material.SetFloat("_Glossiness", .05f);
            go.GetComponent<Renderer>().sharedMaterial = material;
            if (!collision) Object.Destroy(go.GetComponent<Collider>());
            return go;
        }
        private static Color ColorOf(string value) { ColorUtility.TryParseHtmlString("#" + value, out var color); return color; }
    }
}
