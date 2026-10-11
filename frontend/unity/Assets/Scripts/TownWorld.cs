using System.Collections.Generic;
using UnityEngine;

namespace LanguageTown
{
    public sealed class TownWorld
    {
        public Camera Camera { get; private set; }
        public CharacterController Player { get; private set; }
        public bool FirstPerson { get; private set; }
        public bool StreetInvitationsEnabled { get; private set; } = true;
        public bool Locked { get; set; }
        public string Nearby { get; private set; } = "";
        private Transform avatar;
        private float yaw, pitch = 12, fall;
        private bool previousView;
        private float previousYaw, previousPitch;
        private static readonly Dictionary<string, Material> materials = new Dictionary<string, Material>();
        private readonly Transform[] pedestrians = new Transform[6];
        private bool streetEncounterActive;
        private bool streetEncounterArmed = true;
        private float nextStreetEncounterAt;
        private readonly Transform[] hosts = new Transform[3];
        private Transform conversationTarget;
        // The northern block contains Home and Cafe side by side; the southern blocks frame the crossing.
        private readonly Vector3[] stops = { new Vector3(-10.5f, 0, 9), new Vector3(10.5f, 0, 9), new Vector3(10.5f, 0, 25), new Vector3(-20.5f, 0, 9) };
        private readonly string[] names = { "Cafe", "Restaurant", "Airport", "Home" };

        public void Create()
        {
            RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Flat;
            RenderSettings.ambientLight = new Color(.67f, .64f, .59f);
            RenderSettings.fog = true; RenderSettings.fogColor = ColorOf("DDE8DF");
            RenderSettings.fogMode = FogMode.Linear; RenderSettings.fogStartDistance = 55; RenderSettings.fogEndDistance = 105;
            var sun = new GameObject("Afternoon sun").AddComponent<Light>(); sun.type = LightType.Directional;
            sun.intensity = 1.05f; sun.transform.rotation = Quaternion.Euler(50, -35, 0); sun.shadows = LightShadows.None;
            CreateStreets();
            Building(stops[3], "MY HOME", "DBB9A6", "946D63");
            Building(stops[0], "WILLOW CAFE", "A8BFA6", "476956");
            Building(stops[1], "OLIVE KITCHEN", "D7AF92", "805E4F");
            Building(stops[2], "DEPARTURES", "A6BBC6", "557489");
            Building(new Vector3(20.5f, 0, 9), "BOOK & MARKET", "D9C6A6", "786B5A");
            Building(new Vector3(-17, 0, -12), "CORNER STORE", "C9B7AD", "7B665E");
            Building(new Vector3(15, 0, -12), "HOSPITAL · SOON", "CED4CA", "658277");
            CafeInterior(stops[0]);
            StreetFurniture();
            for (int i = 0; i < 3; i++)
            {
                var p = stops[i];
                if (i != 0) Box("Service counter", p + new Vector3(0, .65f, 1.5f), new Vector3(4, 1.3f, .8f), "9F806A");
                hosts[i] = Npc(p + new Vector3(0, 0, 2.5f), i == 0 ? "MIA" : i == 1 ? "LEO" : "SAM", i == 0 ? "537965" : i == 1 ? "BF795E" : "53778D");
                if (i != 0) for (int j = -1; j <= 1; j += 2)
                {
                    Cylinder("Table", p + new Vector3(j * 3, .75f, -1), new Vector3(1.1f, .08f, 1.1f), "B9956B");
                    Box("Table leg", p + new Vector3(j * 3, .35f, -1), new Vector3(.12f, .7f, .12f), "6E746C");
                    Box("Chair", p + new Vector3(j * 3, .4f, -2), new Vector3(.65f, .15f, .65f), "7A947F");
                }
            }
            string[] coats = { "8A8DAF", "B9816E", "668B79", "CFAB62", "85799A", "6F9CA9" };
            for (int i = 0; i < pedestrians.Length; i++)
                pedestrians[i] = Npc(new Vector3(0, 0, -12), i == 0 ? "Alex" : "Walker " + (i + 1), coats[i], false);
            nextStreetEncounterAt = Time.time + 4f;
            var player = new GameObject("Player"); player.transform.position = new Vector3(-4.15f, .3f, -10);
            Player = player.AddComponent<CharacterController>(); Player.height = 1.8f; Player.radius = .32f; Player.center = new Vector3(0, .9f, 0); Player.stepOffset = .3f;
            avatar = Npc(player.transform.position, "Player avatar", "D1885D", false);
            avatar.SetParent(player.transform, true);
            avatar.localRotation = Quaternion.Euler(0, 180, 0);
            Camera = new GameObject("Player Camera").AddComponent<Camera>(); Camera.tag = "MainCamera";
            Camera.nearClipPlane = .08f; Camera.farClipPlane = 110; Camera.fieldOfView = 62;
            Camera.clearFlags = CameraClearFlags.SolidColor; Camera.backgroundColor = ColorOf("DDE8DF");
            Camera.gameObject.AddComponent<AudioListener>();
            UpdateCamera();
        }

        public void Tick(bool inputEnabled)
        {
            MovePedestrians();
            float stride = 0;
            if (inputEnabled && !Locked)
            {
                if (Input.GetKeyDown(KeyCode.V)) FirstPerson = !FirstPerson;
                if (Input.GetMouseButton(1))
                { yaw += Input.GetAxis("Mouse X") * 2.5f; pitch = Mathf.Clamp(pitch - Input.GetAxis("Mouse Y") * 2, -30, 65); }
                var direction = Quaternion.Euler(0, yaw, 0) * new Vector3(Input.GetAxisRaw("Horizontal"), 0, Input.GetAxisRaw("Vertical")).normalized;
                stride = direction.sqrMagnitude > .01f ? Mathf.Sin(Time.time * 11f) * 26f : 0;
                fall = Player.isGrounded ? -2 : fall + Physics.gravity.y * Time.deltaTime;
                Player.Move((direction * 4.2f + Vector3.up * fall) * Time.deltaTime);
                Player.transform.rotation = Quaternion.Euler(0, yaw, 0);
            }
            AnimateSteps(avatar, stride);
            Nearby = "";
            for (int i = 0; i < stops.Length; i++)
                if (IsInsidePlace(Player.transform.position, stops[i])) Nearby = names[i];
            if (!streetEncounterActive && pedestrians[0] != null &&
                !WithinStreetEncounterRange(Player.transform.position, pedestrians[0].position, 3.6f))
                streetEncounterArmed = true;
            UpdateCamera();
        }
        public bool TryStartStreetEncounter(bool inputEnabled)
        {
            if (!inputEnabled || Locked || pedestrians[0] == null ||
                !CanOfferStreetEncounter(StreetInvitationsEnabled, streetEncounterArmed, streetEncounterActive,
                    Time.time, nextStreetEncounterAt, Player.transform.position, pedestrians[0].position))
                return false;
            streetEncounterActive = true;
            streetEncounterArmed = false;
            FacePlayer(pedestrians[0]);
            return true;
        }
        public void SetStreetInvitationsEnabled(bool enabled) { StreetInvitationsEnabled = enabled; }
        public void EndStreetEncounter(float cooldownSeconds = 600f)
        {
            if (!streetEncounterActive) return;
            streetEncounterActive = false;
            nextStreetEncounterAt = Time.time + Mathf.Max(0, cooldownSeconds);
        }
        public static bool CanOfferStreetEncounter(bool enabled, bool armed, bool active, float now, float nextAllowed,
            Vector3 player, Vector3 walker)
        {
            return enabled && armed && !active && now >= nextAllowed &&
                WithinStreetEncounterRange(player, walker, 2.6f);
        }
        public static bool WithinStreetEncounterRange(Vector3 player, Vector3 walker, float radius)
        {
            player.y = walker.y = 0;
            return (player - walker).sqrMagnitude <= radius * radius;
        }
        public static bool IsInsidePlace(Vector3 player, Vector3 stop)
        {
            return Mathf.Abs(player.x - stop.x) < 4.1f && player.z > stop.z - 3.4f && player.z < stop.z + 3.6f;
        }
        private void FacePlayer(Transform walker)
        {
            Vector3 direction = Player.transform.position - walker.position;
            direction.y = 0;
            if (direction.sqrMagnitude > .01f) walker.rotation = Quaternion.LookRotation(-direction);
        }
        private void MovePedestrians()
        {
            for (int i = 0; i < hosts.Length; i++)
            {
                if (Locked && conversationTarget == hosts[i])
                { AnimateSteps(hosts[i], 0); continue; }
                var origin = stops[i] + new Vector3(0, 0, 2.5f);
                hosts[i].position = origin + new Vector3(Mathf.Sin(Time.time * .65f + i * 2.1f) * 1.15f, 0, 0);
                hosts[i].rotation = Quaternion.Euler(0, Mathf.Cos(Time.time * .65f + i * 2.1f) * 28f, 0);
                AnimateSteps(hosts[i], Mathf.Cos(Time.time * .65f + i * 2.1f) * .3f);
            }
            for (int i = 0; i < pedestrians.Length; i++)
            {
                if (i == 0 && streetEncounterActive)
                {
                    FacePlayer(pedestrians[i]); AnimateSteps(pedestrians[i], 0); continue;
                }
                float distance = Mathf.PingPong(Time.time * (1.0f + i * .11f) + i * 7.1f, 40f);
                bool northbound = Mathf.Repeat(Time.time * (1.0f + i * .11f) + i * 7.1f, 80f) < 40f;
                float lane = i == 0 ? -5.45f : i % 2 == 0 ? -4.7f : 4.7f;
                pedestrians[i].position = new Vector3(lane + Mathf.Sin(Time.time * .6f + i) * .22f,
                    Mathf.Sin(Time.time * 9f + i) * .025f, -13f + distance);
                pedestrians[i].rotation = Quaternion.Euler(0, northbound ? 180f : 0f, 0);
                AnimateSteps(pedestrians[i], Mathf.Sin(Time.time * (7f + i * .3f) + i) * 25f);
            }
        }
        private static void AnimateSteps(Transform actor, float angle)
        {
            actor.Find("Left leg").localRotation = Quaternion.Euler(angle, 0, 0);
            actor.Find("Right leg").localRotation = Quaternion.Euler(-angle, 0, 0);
            actor.Find("Left arm").localRotation = Quaternion.Euler(-angle * .65f, 0, 0);
            actor.Find("Right arm").localRotation = Quaternion.Euler(angle * .65f, 0, 0);
        }
        public void Travel(string destination)
        {
            int i = System.Array.IndexOf(names, destination); if (i < 0 || Locked) return;
            Player.enabled = false; Player.transform.position = stops[i] + new Vector3(0, .25f, -2);
            Player.enabled = true; yaw = 0; pitch = 10; fall = 0;
        }
        public void ConversationView(bool active, bool faceStreetSpeaker = false)
        {
            if (active)
            {
                previousView = FirstPerson; previousYaw = yaw; previousPitch = pitch;
                FirstPerson = true; pitch = faceStreetSpeaker ? 0 : 3;
                int hostIndex = System.Array.IndexOf(names, Nearby);
                conversationTarget = faceStreetSpeaker ? pedestrians[0] :
                    hostIndex >= 0 && hostIndex < hosts.Length ? hosts[hostIndex] : null;
                if (conversationTarget != null)
                { Vector3 direction = conversationTarget.position - Player.transform.position; yaw = Mathf.Atan2(direction.x, direction.z) * Mathf.Rad2Deg; }
            }
            else { FirstPerson = previousView; yaw = previousYaw; pitch = previousPitch; conversationTarget = null; }
            Camera.fieldOfView = active ? (faceStreetSpeaker ? 55 : 46) : 62;
            Locked = active; UpdateCamera();
        }
        private void UpdateCamera()
        {
            avatar.gameObject.SetActive(!FirstPerson);
            Vector3 head = Player.transform.position + Vector3.up * 1.65f;
            Quaternion rotation = Quaternion.Euler(pitch, yaw, 0);
            Vector3 target = FirstPerson ? head : head - rotation * Vector3.forward * 4.2f + Vector3.up * .35f;
            if (Locked && conversationTarget == pedestrians[0]) target -= rotation * Vector3.forward * .65f;
            if (!FirstPerson && Physics.Linecast(head, target, out var hit)) target = hit.point + hit.normal * .2f;
            Camera.transform.SetPositionAndRotation(target, rotation);
        }
        private static void CreateStreets()
        {
            Box("Grass ground", new Vector3(0, -.32f, 6), new Vector3(74, .5f, 76), "AEBE9D");
            Box("North south asphalt", new Vector3(0, -.045f, 6), new Vector3(7.2f, .1f, 73), "626F70");
            Box("East west asphalt", new Vector3(0, -.04f, 0), new Vector3(70, .1f, 7.2f), "626F70");
            foreach (float side in new[] { -1f, 1f })
            {
                Box("Long sidewalk", new Vector3(side * 4.8f, .045f, 6), new Vector3(2.2f, .16f, 73), "DED5BF");
                Box("Cross street sidewalk", new Vector3(0, .045f, side * 4.3f), new Vector3(70, .16f, 1.3f), "DED5BF");
                Box("Long curb", new Vector3(side * 3.67f, .09f, 6), new Vector3(.13f, .22f, 73), "F1E8D4");
                Box("Cross street curb", new Vector3(0, .09f, side * 3.67f), new Vector3(70, .22f, .13f), "F1E8D4");
            }
            // Restore the open crossing where the two sidewalks intersect.
            Box("Crossing junction", new Vector3(0, .015f, 0), new Vector3(7.7f, .035f, 7.7f), "626F70", false);
            for (int z = -28; z <= 37; z += 5)
                if (Mathf.Abs(z) > 7) Box("North south lane dash", new Vector3(0, .019f, z), new Vector3(.1f, .015f, 2.2f), "F5D78B", false);
            for (int x = -31; x <= 31; x += 5)
                if (Mathf.Abs(x) > 7) Box("East west lane dash", new Vector3(x, .02f, 0), new Vector3(2.2f, .015f, .1f), "F5D78B", false);
            for (int i = 0; i < 8; i++)
            {
                float stripe = -3.15f + i * .9f;
                Box("North crossing zebra", new Vector3(-4.8f, .027f, stripe), new Vector3(2.7f, .018f, .44f), "F5F1E5", false);
                Box("South crossing zebra", new Vector3(4.8f, .027f, stripe), new Vector3(2.7f, .018f, .44f), "F5F1E5", false);
            }
            for (int x = -29; x <= 29; x += 2)
            {
                Box("Sidewalk seam north", new Vector3(x, .133f, 4.3f), new Vector3(.035f, .012f, 1.2f), "C9BEAB", false);
                Box("Sidewalk seam south", new Vector3(x, .133f, -4.3f), new Vector3(.035f, .012f, 1.2f), "C9BEAB", false);
            }
        }
        private static void Building(Vector3 p, string name, string wall, string trim)
        {
            Box(name + " floor", p, new Vector3(9, .17f, 8), "E9DFCB");
            Box(name + " rear wall", p + new Vector3(0, 2.12f, 4), new Vector3(9, 4.2f, .32f), wall);
            Box(name + " west wall", p + new Vector3(-4.5f, 2.12f, 0), new Vector3(.32f, 4.2f, 8), wall);
            Box(name + " east wall", p + new Vector3(4.5f, 2.12f, 0), new Vector3(.32f, 4.2f, 8), wall);
            Box(name + " roof", p + new Vector3(0, 4.27f, 0), new Vector3(9.4f, .2f, 8.4f), trim);
            Box(name + " roof coping", p + new Vector3(0, 4.48f, -4.12f), new Vector3(9.5f, .25f, .35f), "F3EBDD");
            // Keep the raised facade below the windows, but leave the centre doorway clear.
            // A continuous .63 m base was taller than the player's .3 m step offset.
            foreach (float side in new[] { -1f, 1f })
                Box(name + " facade base", p + new Vector3(side * 2.78f, .38f, -4), new Vector3(3.44f, .63f, .3f), trim);
            Box(name + " door threshold", p + new Vector3(0, .055f, -4), new Vector3(2.12f, .025f, .34f), "F5EBDD", false);
            Box(name + " fascia", p + new Vector3(0, 3.53f, -4.03f), new Vector3(9.2f, 1.12f, .38f), trim);
            Box(name + " door header", p + new Vector3(0, 2.88f, -4.04f), new Vector3(2.2f, .2f, .24f), "F5EBDD");
            Box(name + " door left", p + new Vector3(-1.08f, 1.65f, -4.04f), new Vector3(.12f, 2.25f, .24f), "F5EBDD");
            Box(name + " door right", p + new Vector3(1.08f, 1.65f, -4.04f), new Vector3(.12f, 2.25f, .24f), "F5EBDD");
            foreach (float side in new[] { -1f, 1f })
            {
                Box(name + " window pier", p + new Vector3(side * 4.37f, 1.7f, -4.04f), new Vector3(.26f, 2.5f, .25f), "F5EBDD");
                Box(name + " window mullion", p + new Vector3(side * 2.75f, 1.7f, -4.08f), new Vector3(.09f, 2.45f, .16f), trim);
                Glass(name + " view-through window", p + new Vector3(side * 2.72f, 1.7f, -4.02f), new Vector3(3.18f, 2.45f, .06f), true);
                Box(name + " window sill", p + new Vector3(side * 2.75f, .5f, -4.13f), new Vector3(3.3f, .13f, .3f), "F5EBDD");
            }
            // The clear door pane has no collider, so the character can enter the furnished room.
            Glass(name + " walk-through glass door", p + new Vector3(0, 1.65f, -4.01f), new Vector3(2.04f, 2.28f, .045f), false);
            Box(name + " door handle", p + new Vector3(.72f, 1.35f, -4.14f), new Vector3(.08f, .27f, .08f), "E8D1A2", false);
            Box(name + " awning", p + new Vector3(0, 3.03f, -4.52f), new Vector3(9.45f, .13f, 1.15f), "EFE5CD", false);
            Box(name + " awning edge", p + new Vector3(0, 2.96f, -5.07f), new Vector3(9.45f, .16f, .09f), trim, false);
            Label(name, p + new Vector3(0, 3.51f, -4.31f), .034f, "FFF8E9");
            if (name == "WILLOW CAFE")
            {
                Planter(p + new Vector3(-3.6f, 0, -5.15f));
                Planter(p + new Vector3(3.6f, 0, -5.15f));
            }
        }
        private static void CafeInterior(Vector3 p)
        {
            Box("Cafe warm floor", p + new Vector3(0, .095f, 0), new Vector3(8.65f, .025f, 7.7f), "C9AA86", false);
            for (int x = -3; x <= 3; x += 2)
                Box("Cafe floor seam", p + new Vector3(x, .112f, 0), new Vector3(.025f, .008f, 7.4f), "A9896D", false);
            for (int z = -3; z <= 3; z += 2)
                Box("Cafe floor seam", p + new Vector3(0, .113f, z), new Vector3(8.3f, .008f, .025f), "A9896D", false);
            Box("Cafe entrance rug", p + new Vector3(0, .13f, -2.55f), new Vector3(1.7f, .035f, 1.15f), "7B9B86", false);
            Box("Cafe counter base", p + new Vector3(0, .56f, 1.55f), new Vector3(4.15f, 1.08f, .95f), "8B694F");
            Box("Cafe counter top", p + new Vector3(0, 1.14f, 1.55f), new Vector3(4.42f, .14f, 1.16f), "E8D8B8");
            for (int i = -1; i <= 1; i++)
                Box("Cafe counter slat", p + new Vector3(i * 1.15f, .57f, 1.055f), new Vector3(.07f, .85f, .055f), "C8A37E", false);
            Box("Cafe menu board", p + new Vector3(0, 2.45f, 3.75f), new Vector3(3.55f, 1.25f, .16f), "385146", false);
            Label("COFFEE  ·  TEA", p + new Vector3(0, 2.49f, 3.63f), .027f, "F7EBD3");
            Box("Cafe coffee machine", p + new Vector3(-1.28f, 1.5f, 1.76f), new Vector3(.62f, .58f, .42f), "B7C4B8");
            Cylinder("Cafe cup", p + new Vector3(.7f, 1.33f, 1.45f), new Vector3(.11f, .16f, .11f), "F9F3E7");
            for (int side = -1; side <= 1; side += 2)
            {
                Vector3 t = p + new Vector3(side * 2.8f, 0, -.85f);
                Cylinder("Cafe table top", t + Vector3.up * .76f, new Vector3(.88f, .08f, .88f), "EAD8B5");
                Box("Cafe table pedestal", t + Vector3.up * .38f, new Vector3(.14f, .72f, .14f), "6A7568");
                Box("Cafe chair seat", t + new Vector3(0, .47f, -1.18f), new Vector3(.8f, .13f, .7f), "8AAB93");
                Box("Cafe chair back", t + new Vector3(0, .82f, -1.5f), new Vector3(.8f, .68f, .12f), "8AAB93");
                Box("Cafe pendant cord", p + new Vector3(side * 2.45f, 3.55f, -.5f), new Vector3(.035f, .7f, .035f), "6C6558", false);
                Shape(PrimitiveType.Sphere, "Cafe pendant shade", p + new Vector3(side * 2.45f, 3.12f, -.5f), new Vector3(.55f, .28f, .55f), "F3D9A8", false);
            }
            Box("Cafe rear shelf", p + new Vector3(3.15f, 2.15f, 3.72f), new Vector3(1.8f, .13f, .42f), "AD8867");
            for (int i = 0; i < 3; i++)
                Cylinder("Cafe shelf jar", p + new Vector3(2.65f + i * .48f, 2.38f, 3.62f), new Vector3(.15f, .2f, .15f), i == 1 ? "B8C7A9" : "E3C6A1");
        }
        private static void StreetFurniture()
        {
            foreach (float z in new[] { -28f, -20f, 19f, 34f })
            {
                Tree(new Vector3(-7.1f, 0, z)); Tree(new Vector3(7.1f, 0, z));
            }
            Lamp(new Vector3(-6.8f, 0, -5.2f)); Lamp(new Vector3(6.8f, 0, 5.2f));
            Planter(new Vector3(-6.4f, 0, 17)); Planter(new Vector3(6.4f, 0, -14));
            Box("Bus stop bench", new Vector3(-11.8f, .48f, -5.2f), new Vector3(2.3f, .16f, .57f), "B98765");
            Box("Bus stop back", new Vector3(-11.8f, 1.05f, -5.43f), new Vector3(2.3f, .95f, .13f), "B98765");
            Box("Bus stop roof", new Vector3(-11.8f, 2.62f, -5.2f), new Vector3(3.6f, .14f, 1.45f), "66877E");
            Box("Bus stop post", new Vector3(-13.45f, 1.31f, -5.2f), new Vector3(.12f, 2.5f, .12f), "526B66");
            Box("Bus stop post", new Vector3(-10.15f, 1.31f, -5.2f), new Vector3(.12f, 2.5f, .12f), "526B66");
            Label("BUS STOP", new Vector3(-11.8f, 2.82f, -5.94f), .028f, "385247");
            Box("Parked bus body", new Vector3(-15.5f, 1.08f, -1.5f), new Vector3(5.9f, 1.75f, 2.1f), "E7E1D2");
            Box("Parked bus stripe", new Vector3(-15.5f, .85f, -2.57f), new Vector3(5.95f, .26f, .05f), "668C85", false);
            Glass("Parked bus windows", new Vector3(-15.5f, 1.5f, -2.575f), new Vector3(5.35f, .62f, .055f), false);
            for (int side = -1; side <= 1; side += 2)
            {
                var wheel = Cylinder("Bus wheel", new Vector3(-15.5f + side * 2f, .38f, -2.61f), new Vector3(.38f, .09f, .38f), "414946");
                wheel.transform.rotation = Quaternion.Euler(90, 0, 0);
            }
        }
        private static void Lamp(Vector3 p)
        {
            Cylinder("Street lamp post", p + Vector3.up * 1.72f, new Vector3(.08f, 1.7f, .08f), "52635C");
            Shape(PrimitiveType.Sphere, "Street lamp globe", p + Vector3.up * 3.5f, new Vector3(.46f, .46f, .46f), "F5DFB0", false);
        }
        private static void Planter(Vector3 p)
        {
            Box("Terracotta planter", p + Vector3.up * .3f, new Vector3(1.05f, .5f, .6f), "B48168");
            for (int i = -1; i <= 1; i++)
                Shape(PrimitiveType.Sphere, "Planter shrub", p + new Vector3(i * .3f, .7f, 0), new Vector3(.55f, .53f, .5f), "718D70", false);
        }
        private static Transform Npc(Vector3 p, string name, string color, bool nameplate = true)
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
            if (nameplate) Box(name + " apron", p + new Vector3(0, .95f, -.26f), new Vector3(.4f, .65f, .06f), "EBD7B7", false).transform.SetParent(root, true);
            return root;
        }
        private static void Limb(Transform root, string name, Vector3 pivot, Vector3 offset, Vector3 scale, string color)
        {
            var joint = new GameObject(name).transform; joint.SetParent(root, false); joint.localPosition = pivot;
            var mesh = Shape(PrimitiveType.Capsule, name + " mesh", root.position + pivot + offset, scale, color, false).transform;
            mesh.SetParent(joint, true);
        }
        private static void Tree(Vector3 p)
        {
            Cylinder("Trunk", p + Vector3.up * 1.2f, new Vector3(.2f, 1.2f, .2f), "957C5C");
            Shape(PrimitiveType.Sphere, "Tree canopy", p + Vector3.up * 3, new Vector3(2.4f, 2.8f, 2.4f), "86A27A", false);
        }
        private static GameObject Label(string text, Vector3 p, float size, string color)
        {
            var label = Object.Instantiate(Resources.Load<GameObject>("Primitives/Label")).GetComponent<TextMesh>(); label.text = text; label.fontSize = 64;
            label.characterSize = size; label.anchor = TextAnchor.MiddleCenter; label.color = ColorOf(color); label.transform.position = p;
            return label.gameObject;
        }
        private static GameObject Box(string name, Vector3 p, Vector3 scale, string color, bool collision = true) { return Shape(PrimitiveType.Cube, name, p, scale, color, collision); }
        private static GameObject Cylinder(string name, Vector3 p, Vector3 scale, string color) { return Shape(PrimitiveType.Cylinder, name, p, scale, color, true); }
        private static GameObject Glass(string name, Vector3 p, Vector3 scale, bool collision)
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
        private static GameObject Shape(PrimitiveType type, string name, Vector3 p, Vector3 scale, string color, bool collision)
        {
            var go = Object.Instantiate(Resources.Load<GameObject>("Primitives/" + type)); go.name = name; go.transform.position = p; go.transform.localScale = scale;
            var renderer = go.GetComponent<Renderer>();
            if (!materials.TryGetValue(color, out var material))
            {
                material = new Material(renderer.sharedMaterial); material.color = ColorOf(color);
                if (material.HasProperty("_Glossiness")) material.SetFloat("_Glossiness", .08f);
                materials[color] = material;
            }
            renderer.sharedMaterial = material;
            if (!collision)
            {
                var collider = go.GetComponent<Collider>();
                collider.enabled = false;
                Object.Destroy(collider);
            }
            return go;
        }
        private static Color ColorOf(string value) { ColorUtility.TryParseHtmlString("#" + value, out var color); return color; }
    }
}
