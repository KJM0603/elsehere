using System.Collections.Generic;
using UnityEngine;

namespace LanguageTown
{
    public sealed class Interaction
    {
        public static readonly Interaction None = new Interaction("", "", "", "");
        public readonly string Kind, Target, Name, Label;
        public readonly Seat Seat;
        public Interaction(string kind, string target, string name, string label, Seat seat = null)
        { Kind = kind; Target = target; Name = name; Label = label; Seat = seat; }
    }

    public sealed class TownWorld
    {
        public const string PlayerName = "Player avatar";
        public static readonly string[] PlaceIds = { "Cafe", "Restaurant", "Airport", "Home" };
        public static readonly Vector3 TownStart = new Vector3(-4.15f, .3f, -10);
        private static readonly Vector3 TaxiStart = new Vector3(13.5f, 0, 1.8f);

        public Camera Camera { get; private set; }
        public CharacterController Player { get; private set; }
        public bool FirstPerson { get; private set; }
        public bool StreetInvitationsEnabled { get; private set; } = true;
        public bool Locked { get; set; }
        public string Space { get; private set; } = "Town";
        public Interaction Action { get; private set; } = Interaction.None;
        public Word Looked { get; private set; }
        public bool Sitting { get { return seat != null; } }
        public bool Riding { get; private set; }
        public bool Previewing { get; private set; }
        public HomeDecor Decor { get; private set; }
        public AvatarStyle Style { get; private set; }
        public Transform Taxi { get; private set; }
        public readonly Dictionary<string, Place> Places = new Dictionary<string, Place>();
        public readonly List<Seat> Seats = new List<Seat>();
        public Transform Avatar { get { return avatar; } }
        private Transform avatar, driver, conversationTarget;
        private float yaw, pitch = 12, fall;
        private bool previousView;
        private float previousYaw, previousPitch;
        private readonly Transform[] pedestrians = new Transform[6];
        private bool streetEncounterActive, streetEncounterArmed = true;
        private float nextStreetEncounterAt;
        private Seat seat;
        private readonly List<Vector3> route = new List<Vector3>();
        private string rideDestination = "";

        public void Create()
        {
            RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Flat;
            RenderSettings.ambientLight = new Color(.67f, .64f, .59f);
            RenderSettings.fog = true; RenderSettings.fogColor = Blocks.ColorOf("DDE8DF");
            RenderSettings.fogMode = FogMode.Linear; RenderSettings.fogStartDistance = 55; RenderSettings.fogEndDistance = 105;
            // Named decorations are triggers so the centre dot can name them; nothing else should hit them.
            Physics.queriesHitTriggers = false;
            var sun = new GameObject("Afternoon sun").AddComponent<Light>(); sun.type = LightType.Directional;
            sun.intensity = 1.05f; sun.transform.rotation = Quaternion.Euler(50, -35, 0); sun.shadows = LightShadows.None;
            CreateStreets();
            var home = new Vector3(-20.5f, 0, 9); var cafe = new Vector3(-10.5f, 0, 9);
            var restaurant = new Vector3(10.5f, 0, 9); var airport = new Vector3(10.5f, 0, 25);
            Building(home, "MY HOME", "DBB9A6", "946D63");
            Building(cafe, "WILLOW CAFE", "A8BFA6", "476956");
            Building(restaurant, "OLIVE KITCHEN", "D7AF92", "805E4F");
            Building(airport, "DEPARTURES", "A6BBC6", "557489");
            Building(new Vector3(20.5f, 0, 9), "BOOK & MARKET", "D9C6A6", "786B5A");
            Building(new Vector3(-17, 0, -12), "CORNER STORE", "C9B7AD", "7B665E");
            Building(new Vector3(15, 0, -12), "HOSPITAL · SOON", "CED4CA", "658277");
            Places["Cafe"] = Interiors.Cafe(cafe, Seats);
            Places["Restaurant"] = Interiors.Restaurant(restaurant, Seats);
            Places["Airport"] = Interiors.Airport(airport, Seats);
            Places["Home"] = Interiors.Home(home);
            Decor = new HomeDecor(Places["Home"]);
            StreetFurniture();
            Seats.Add(new Seat(new Vector3(-11.8f, .56f, -5.2f), 0, "Town", "Bench"));
            BuildTaxi();
            string[] coats = { "8A8DAF", "B9816E", "668B79", "CFAB62", "85799A", "6F9CA9" };
            for (int i = 0; i < pedestrians.Length; i++)
                pedestrians[i] = Blocks.Person(new Vector3(0, 0, -12), i == 0 ? "Alex" : "Walker " + (i + 1), coats[i], false);
            nextStreetEncounterAt = Time.time + 4f;
            var player = new GameObject("Player"); player.transform.position = TownStart;
            Player = player.AddComponent<CharacterController>(); Player.height = 1.8f; Player.radius = .32f; Player.center = new Vector3(0, .9f, 0); Player.stepOffset = .3f;
            avatar = Blocks.Person(player.transform.position, PlayerName, "D1885D", false);
            avatar.SetParent(player.transform, true);
            avatar.localRotation = Quaternion.Euler(0, 180, 0);
            AvatarWardrobe.Dress(avatar, PlayerName);
            Style = AvatarWardrobe.Load();
            AvatarWardrobe.Apply(avatar, PlayerName, Style);
            Blocks.SetLayer(player.transform, Blocks.IgnoreRaycastLayer);
            Camera = new GameObject("Player Camera").AddComponent<Camera>(); Camera.tag = "MainCamera";
            Camera.nearClipPlane = .08f; Camera.farClipPlane = 110; Camera.fieldOfView = 62;
            Camera.clearFlags = CameraClearFlags.SolidColor; Camera.backgroundColor = Blocks.ColorOf("DDE8DF");
            Camera.gameObject.AddComponent<AudioListener>();
            UpdateCamera();
        }

        public void Tick(bool inputEnabled)
        {
            MovePeople();
            float stride = 0;
            if (inputEnabled && !Locked && !Riding)
            {
                if (Input.GetKeyDown(KeyCode.V)) FirstPerson = !FirstPerson;
                if (Input.GetMouseButton(1))
                { yaw += Input.GetAxis("Mouse X") * 2.5f; pitch = Mathf.Clamp(pitch - Input.GetAxis("Mouse Y") * 2, -30, 65); }
                var input = new Vector3(Input.GetAxisRaw("Horizontal"), 0, Input.GetAxisRaw("Vertical"));
                if (Sitting) { if (input.sqrMagnitude > .01f) StandUp(); }
                else
                {
                    var direction = Quaternion.Euler(0, yaw, 0) * input.normalized;
                    stride = direction.sqrMagnitude > .01f ? Mathf.Sin(Time.time * 11f) * 26f : 0;
                    fall = Player.isGrounded ? -2 : fall + Physics.gravity.y * Time.deltaTime;
                    Player.Move((direction * 4.2f + Vector3.up * fall) * Time.deltaTime);
                    Player.transform.rotation = Quaternion.Euler(0, yaw, 0);
                }
            }
            if (Sitting) Blocks.Sit(avatar); else Blocks.Walk(avatar, stride);
            if (!streetEncounterActive && pedestrians[0] != null &&
                !WithinStreetEncounterRange(Player.transform.position, pedestrians[0].position, 3.6f))
                streetEncounterArmed = true;
            UpdateAction();
            UpdateLook();
            if (!Riding) UpdateCamera();
        }

        // The nearest thing the player can do with E. Interiors and town never share targets.
        public void UpdateAction()
        {
            if (Locked || Riding || Previewing) { Action = Interaction.None; return; }
            if (Sitting) { Action = new Interaction("stand", "", seat.Name, "E · 일어나기"); return; }
            Vector3 p = Player.transform.position;
            Interaction best = Interaction.None;
            float bestDistance = float.MaxValue;
            void Consider(Vector3 point, float radius, Interaction candidate)
            {
                float distance = Flat(p, point);
                if (distance <= radius && distance < bestDistance) { best = candidate; bestDistance = distance; }
            }
            if (Space == "Town")
            {
                foreach (var place in Places.Values) Consider(place.DoorPoint, 1.5f, new Interaction("enter", place.Id, place.Title, "E · 들어가기"));
                Consider(Taxi.position, 3f, new Interaction("taxi", "Taxi", "Taxi · Joe", "E · 택시 타기"));
            }
            else
            {
                var place = Places[Space];
                Consider(place.ExitPoint, 1.3f, new Interaction("exit", place.Id, place.Title, "E · 밖으로 나가기"));
                if (place.Host != null) Consider(place.TalkPoint, 1.6f, new Interaction("talk", place.Id, HostTitle(place.Id), "E · 대화하기"));
                if (Space == "Home")
                {
                    Consider(place.Origin + new Vector3(4.1f, 0, 1.5f), 1.3f, new Interaction("reports", "Home", "Journal desk", "E · 학습 기록 보기"));
                    Consider(place.Origin + new Vector3(-4.6f, 0, 1.5f), 1.3f, new Interaction("avatar", "Home", "Mirror", "E · 나 꾸미기"));
                    foreach (var s in Decor.Seats()) Consider(s.Position, 1.1f, new Interaction("sit", s.Space, s.Name, "E · 앉기", s));
                }
            }
            foreach (var s in Seats)
                if (s.Space == Space) Consider(s.Position, 1.1f, new Interaction("sit", s.Space, s.Name, "E · 앉기", s));
            Action = best;
        }
        // The centre dot names the first labelled thing it meets; a solid unnamed surface hides what is behind it.
        public void UpdateLook()
        {
            Looked = null;
            if (Riding || Camera == null) return;
            var hits = Physics.RaycastAll(CentreRay(), 14f, ~(1 << Blocks.IgnoreRaycastLayer), QueryTriggerInteraction.Collide);
            System.Array.Sort(hits, (a, b) => a.distance.CompareTo(b.distance));
            foreach (var hit in hits)
            {
                var word = Lexicon.Find(hit.collider.name);
                if (word != null) { Looked = word; return; }
                if (!hit.collider.isTrigger) return;
            }
        }
        public Ray CentreRay() { return Camera.ViewportPointToRay(new Vector3(.5f, .5f, 0)); }
        public Transform PointedTransform()
        {
            return Physics.Raycast(CentreRay(), out var hit, 14f, ~(1 << Blocks.IgnoreRaycastLayer), QueryTriggerInteraction.Collide) ? hit.collider.transform : null;
        }

        public bool Enter(string id)
        {
            if (!Places.TryGetValue(id, out var place) || Locked || Riding) return false;
            seat = null; Space = id; Teleport(place.Spawn, 0);
            return true;
        }
        public bool Exit()
        {
            if (Space == "Town" || Locked || Riding) return false;
            var place = Places[Space];
            seat = null; Space = "Town"; Teleport(place.OutsideSpawn, 180);
            return true;
        }
        public void Travel(string destination)
        {
            if (Locked || Riding) return;
            if (destination == "Town") { seat = null; Space = "Town"; Teleport(TownStart, 0); }
            else Enter(destination);
        }
        public void SitDown(Seat target)
        {
            if (target == null || Locked || Riding) return;
            seat = target;
            Player.enabled = false;
            // The avatar's hips sit .82 m above its feet; lower the body so they rest on the cushion.
            Player.transform.SetPositionAndRotation(target.Position + Vector3.down * .78f, Quaternion.Euler(0, target.Yaw, 0));
            yaw = target.Yaw; pitch = 8;
            Physics.SyncTransforms();
        }
        public void StandUp()
        {
            if (seat == null) return;
            var standing = seat.StandPoint; standing.y = .3f;
            float facing = seat.Yaw; seat = null;
            Teleport(standing, facing);
        }
        private void Teleport(Vector3 position, float facing)
        {
            Player.enabled = false;
            Player.transform.SetPositionAndRotation(position, Quaternion.Euler(0, facing, 0));
            Player.enabled = true; yaw = facing; pitch = 10; fall = 0;
            Physics.SyncTransforms();
            UpdateCamera();
        }

        public bool TryStartStreetEncounter(bool inputEnabled)
        {
            if (!inputEnabled || Locked || Riding || Sitting || Space != "Town" || pedestrians[0] == null ||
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

        public void ConversationView(bool active, string location = "")
        {
            if (active)
            {
                previousView = FirstPerson; previousYaw = yaw; previousPitch = pitch;
                FirstPerson = true;
                conversationTarget = location == "Street" ? pedestrians[0] : location == "Taxi" ? driver :
                    Places.TryGetValue(location, out var place) ? place.Host : null;
                if (conversationTarget != null)
                {
                    Vector3 eye = Player.transform.position + Vector3.up * 1.65f;
                    Vector3 face = conversationTarget.position + Vector3.up * (location == "Taxi" ? 1.15f : 1.8f);
                    Vector3 direction = face - eye;
                    yaw = Mathf.Atan2(direction.x, direction.z) * Mathf.Rad2Deg;
                    pitch = Mathf.Clamp(-Mathf.Atan2(direction.y, new Vector2(direction.x, direction.z).magnitude) * Mathf.Rad2Deg, -20, 25);
                }
            }
            else { FirstPerson = previousView; yaw = previousYaw; pitch = previousPitch; conversationTarget = null; }
            Camera.fieldOfView = active ? (location == "Street" ? 55 : location == "Taxi" ? 52 : 46) : 62;
            Locked = active; UpdateCamera();
        }
        // Turns the player toward an open direction and frames them from the front.
        public void AvatarView(bool active)
        {
            Previewing = active; Locked = active;
            if (active)
            {
                Vector3 head = Player.transform.position + Vector3.up * 1.4f;
                for (int turn = 0; turn < 4; turn++)
                {
                    Vector3 front = Quaternion.Euler(0, yaw, 0) * Vector3.forward;
                    if (!Physics.Linecast(head, head + front * 2.8f)) break;
                    yaw += 90;
                }
                Player.transform.rotation = Quaternion.Euler(0, yaw, 0);
            }
            UpdateCamera();
        }
        public void ApplyStyle() { AvatarWardrobe.Apply(avatar, PlayerName, Style); }

        public bool StartRide(string destination)
        {
            if (!Drops.TryGetValue(destination, out var drop) || Riding) return false;
            seat = null; route.Clear();
            Vector3 from = Taxi.position;
            bool sameStreet = OnCrossStreet(from) && OnCrossStreet(drop.Road) && Mathf.Sign(from.x) == Mathf.Sign(drop.Road.x);
            if (!sameStreet) route.Add(Vector3.zero);
            route.Add(drop.Road);
            Riding = true; rideDestination = destination;
            Player.enabled = false; Space = "Town";
            avatar.gameObject.SetActive(false);
            return true;
        }
        public bool TickRide(float dt)
        {
            if (!Riding) return false;
            float step = 11f * dt;
            while (route.Count > 0 && step > 0)
            {
                Vector3 delta = route[0] - Taxi.position; delta.y = 0;
                float distance = delta.magnitude;
                if (distance > .01f) Taxi.rotation = Quaternion.Slerp(Taxi.rotation, Quaternion.LookRotation(delta / distance), Mathf.Clamp01(dt * 6));
                if (distance <= step) { Taxi.position = route[0]; step -= distance; route.RemoveAt(0); }
                else { Taxi.position += delta / distance * step; step = 0; }
            }
            Player.transform.position = Taxi.position + Vector3.up * .3f;
            Vector3 eye = Taxi.position - Taxi.forward * 7.5f + Vector3.up * 3.4f;
            Camera.transform.SetPositionAndRotation(eye, Quaternion.LookRotation(Taxi.position + Vector3.up * .8f - eye));
            if (route.Count > 0) return false;
            var drop = Drops[rideDestination];
            Taxi.rotation = Quaternion.LookRotation(drop.Heading);
            Riding = false;
            Teleport(drop.Sidewalk, drop.Facing);
            return true;
        }
        private sealed class Drop
        {
            public Vector3 Road, Sidewalk, Heading; public float Facing;
            public Drop(Vector3 road, Vector3 sidewalk, Vector3 heading, float facing) { Road = road; Sidewalk = sidewalk; Heading = heading; Facing = facing; }
        }
        // Drop-off points beside each door; vehicles keep to the right-hand lane.
        private static readonly Dictionary<string, Drop> Drops = new Dictionary<string, Drop>
        {
            { "Cafe", new Drop(new Vector3(-10.5f, 0, 1.8f), new Vector3(-10.5f, .3f, 4.25f), Vector3.left, 0) },
            { "Home", new Drop(new Vector3(-20.5f, 0, 1.8f), new Vector3(-20.5f, .3f, 4.25f), Vector3.left, 0) },
            { "Restaurant", new Drop(new Vector3(10.5f, 0, 1.8f), new Vector3(10.5f, .3f, 4.25f), Vector3.left, 0) },
            { "Airport", new Drop(new Vector3(1.8f, 0, 20.2f), new Vector3(8.8f, .3f, 20.2f), Vector3.forward, 90) },
        };
        private static bool OnCrossStreet(Vector3 p) { return Mathf.Abs(p.z) < 3.6f; }

        private static float Flat(Vector3 a, Vector3 b) { a.y = b.y = 0; return Vector3.Distance(a, b); }
        public static string HostTitle(string place)
        {
            return place == "Cafe" ? "Mia · Barista" : place == "Restaurant" ? "Leo · Server" : place == "Airport" ? "Sam · Check-in agent" : "";
        }
        private void FacePlayer(Transform walker)
        {
            Vector3 direction = Player.transform.position - walker.position;
            direction.y = 0;
            if (direction.sqrMagnitude > .01f) walker.rotation = Quaternion.LookRotation(-direction);
        }
        private void MovePeople()
        {
            int i = 0;
            foreach (var place in Places.Values)
            {
                if (place.Host == null) continue;
                if (Locked && conversationTarget == place.Host) { Blocks.Walk(place.Host, 0); continue; }
                float phase = Time.time * .55f + i++ * 2.1f;
                place.Host.position = place.HostSpot + new Vector3(Mathf.Sin(phase) * .7f, 0, 0);
                place.Host.rotation = Quaternion.Euler(0, Mathf.Cos(phase) * 24f, 0);
                Blocks.Walk(place.Host, Mathf.Cos(phase) * .3f);
            }
            for (i = 0; i < pedestrians.Length; i++)
            {
                if (i == 0 && streetEncounterActive)
                {
                    FacePlayer(pedestrians[i]); Blocks.Walk(pedestrians[i], 0); continue;
                }
                float distance = Mathf.PingPong(Time.time * (1.0f + i * .11f) + i * 7.1f, 40f);
                bool northbound = Mathf.Repeat(Time.time * (1.0f + i * .11f) + i * 7.1f, 80f) < 40f;
                float lane = i == 0 ? -5.45f : i % 2 == 0 ? -4.7f : 4.7f;
                pedestrians[i].position = new Vector3(lane + Mathf.Sin(Time.time * .6f + i) * .22f,
                    Mathf.Sin(Time.time * 9f + i) * .025f, -13f + distance);
                pedestrians[i].rotation = Quaternion.Euler(0, northbound ? 180f : 0f, 0);
                Blocks.Walk(pedestrians[i], Mathf.Sin(Time.time * (7f + i * .3f) + i) * 25f);
            }
        }
        private void UpdateCamera()
        {
            avatar.gameObject.SetActive(!Riding && (!FirstPerson || Previewing));
            if (Riding) return;
            if (Previewing)
            {
                Vector3 front = Quaternion.Euler(0, yaw, 0) * Vector3.forward;
                Vector3 eye = Player.transform.position + front * 2.6f + Vector3.up * 1.45f;
                Camera.transform.SetPositionAndRotation(eye, Quaternion.LookRotation(Player.transform.position + Vector3.up * 1.15f - eye));
                return;
            }
            // Seated, the body is lowered .78 m, so the eyes sit slightly higher above the root.
            Vector3 head = Player.transform.position + Vector3.up * (Sitting ? 1.85f : 1.65f);
            Quaternion rotation = Quaternion.Euler(pitch, yaw, 0);
            Vector3 target = FirstPerson ? head : head - rotation * Vector3.forward * 4.2f + Vector3.up * .35f;
            if (Locked && conversationTarget == pedestrians[0]) target -= rotation * Vector3.forward * .65f;
            if (!FirstPerson && Physics.Linecast(head, target, out var hit)) target = hit.point + hit.normal * .2f;
            Camera.transform.SetPositionAndRotation(target, rotation);
        }

        private void BuildTaxi()
        {
            Taxi = new GameObject("Taxi").transform;
            void Part(GameObject go) { go.transform.SetParent(Taxi, true); }
            const string yellow = "E9B949", dark = "2F3438";
            Part(Blocks.Box("Taxi body", new Vector3(0, .62f, 0), new Vector3(1.8f, .7f, 4.2f), yellow));
            Part(Blocks.Box("Taxi stripe", new Vector3(0, .74f, 0), new Vector3(1.83f, .1f, 4.0f), dark, false));
            Part(Blocks.Box("Taxi roof", new Vector3(0, 1.66f, -.15f), new Vector3(1.6f, .08f, 2.2f), yellow));
            foreach (float x in new[] { -.76f, .76f })
                foreach (float z in new[] { -1.2f, .9f })
                    Part(Blocks.Box("Taxi pillar", new Vector3(x, 1.31f, z), new Vector3(.07f, .62f, .07f), dark, false));
            Part(Blocks.Glass("Taxi windows", new Vector3(0, 1.31f, -.15f), new Vector3(1.55f, .6f, 2.1f), false));
            Part(Blocks.Box("Taxi sign", new Vector3(0, 1.8f, -.15f), new Vector3(.6f, .2f, .25f), "F7F2E8"));
            Part(Blocks.Label("TAXI", new Vector3(0, 1.8f, -.285f), .012f, dark));
            Part(Blocks.Label("TAXI", new Vector3(0, 1.8f, -.015f), .012f, dark, 180));
            foreach (float x in new[] { -.6f, .6f })
                Part(Blocks.Box("Taxi headlight", new Vector3(x, .66f, 2.11f), new Vector3(.32f, .14f, .03f), "FFF6D8", false));
            foreach (float x in new[] { -.92f, .92f })
                foreach (float z in new[] { -1.35f, 1.35f })
                {
                    var wheel = Blocks.Cylinder("Taxi wheel", new Vector3(x, .36f, z), new Vector3(.72f, .12f, .72f), dark, false);
                    wheel.transform.rotation = Quaternion.Euler(0, 0, 90);
                    Part(wheel);
                }
            driver = Blocks.Person(new Vector3(-.42f, .14f, .25f), "JOE", "4F6D7A", false);
            driver.localScale = Vector3.one * .65f;
            driver.rotation = Quaternion.Euler(0, 180, 0);
            Blocks.Sit(driver);
            driver.SetParent(Taxi, true);
            Taxi.SetPositionAndRotation(TaxiStart, Quaternion.LookRotation(Vector3.left));
            Blocks.Box("Taxi stand post", new Vector3(14.6f, 1.2f, 4.75f), new Vector3(.1f, 2.4f, .1f), "52635C");
            Blocks.Box("Taxi stand sign", new Vector3(14.6f, 2.45f, 4.72f), new Vector3(.9f, .45f, .06f), yellow, false);
            Blocks.Label("TAXI", new Vector3(14.6f, 2.45f, 4.68f), .02f, dark);
        }
        private static void CreateStreets()
        {
            Blocks.Box("Grass ground", new Vector3(0, -.32f, 6), new Vector3(74, .5f, 76), "AEBE9D");
            Blocks.Box("North south asphalt", new Vector3(0, -.045f, 6), new Vector3(7.2f, .1f, 73), "626F70");
            Blocks.Box("East west asphalt", new Vector3(0, -.04f, 0), new Vector3(70, .1f, 7.2f), "626F70");
            foreach (float side in new[] { -1f, 1f })
            {
                Blocks.Box("Long sidewalk", new Vector3(side * 4.8f, .045f, 6), new Vector3(2.2f, .16f, 73), "DED5BF");
                Blocks.Box("Cross street sidewalk", new Vector3(0, .045f, side * 4.3f), new Vector3(70, .16f, 1.3f), "DED5BF");
                Blocks.Box("Long curb", new Vector3(side * 3.67f, .09f, 6), new Vector3(.13f, .22f, 73), "F1E8D4");
                Blocks.Box("Cross street curb", new Vector3(0, .09f, side * 3.67f), new Vector3(70, .22f, .13f), "F1E8D4");
            }
            // Restore the open crossing where the two sidewalks intersect.
            Blocks.Box("Crossing junction", new Vector3(0, .015f, 0), new Vector3(7.7f, .035f, 7.7f), "626F70", false);
            for (int z = -28; z <= 37; z += 5)
                if (Mathf.Abs(z) > 7) Blocks.Box("North south lane dash", new Vector3(0, .019f, z), new Vector3(.1f, .015f, 2.2f), "F5D78B", false);
            for (int x = -31; x <= 31; x += 5)
                if (Mathf.Abs(x) > 7) Blocks.Box("East west lane dash", new Vector3(x, .02f, 0), new Vector3(2.2f, .015f, .1f), "F5D78B", false);
            for (int i = 0; i < 8; i++)
            {
                float stripe = -3.15f + i * .9f;
                Blocks.Box("North crossing zebra", new Vector3(-4.8f, .027f, stripe), new Vector3(2.7f, .018f, .44f), "F5F1E5", false);
                Blocks.Box("South crossing zebra", new Vector3(4.8f, .027f, stripe), new Vector3(2.7f, .018f, .44f), "F5F1E5", false);
            }
            for (int x = -29; x <= 29; x += 2)
            {
                Blocks.Box("Sidewalk seam north", new Vector3(x, .133f, 4.3f), new Vector3(.035f, .012f, 1.2f), "C9BEAB", false);
                Blocks.Box("Sidewalk seam south", new Vector3(x, .133f, -4.3f), new Vector3(.035f, .012f, 1.2f), "C9BEAB", false);
            }
            // The airport faces the green behind Olive Kitchen, so a path links its door to the main sidewalk.
            Blocks.Box("Airport walkway", new Vector3(8.45f, .045f, 20.2f), new Vector3(5.2f, .16f, 1.8f), "DED5BF");
        }
        // Facades are closed: doors lead to separate interior rooms instead of a see-through shell.
        private static void Building(Vector3 p, string name, string wall, string trim)
        {
            Blocks.Box(name + " floor", p, new Vector3(9, .17f, 8), "E9DFCB");
            Blocks.Box(name + " rear wall", p + new Vector3(0, 2.12f, 4), new Vector3(9, 4.2f, .32f), wall);
            Blocks.Box(name + " west wall", p + new Vector3(-4.5f, 2.12f, 0), new Vector3(.32f, 4.2f, 8), wall);
            Blocks.Box(name + " east wall", p + new Vector3(4.5f, 2.12f, 0), new Vector3(.32f, 4.2f, 8), wall);
            Blocks.Box(name + " roof", p + new Vector3(0, 4.27f, 0), new Vector3(9.4f, .2f, 8.4f), trim);
            Blocks.Box(name + " roof coping", p + new Vector3(0, 4.48f, -4.12f), new Vector3(9.5f, .25f, .35f), "F3EBDD");
            foreach (float side in new[] { -1f, 1f })
                Blocks.Box(name + " facade base", p + new Vector3(side * 2.78f, .38f, -4), new Vector3(3.44f, .63f, .3f), trim);
            Blocks.Box(name + " door threshold", p + new Vector3(0, .055f, -4), new Vector3(2.12f, .025f, .34f), "F5EBDD", false);
            Blocks.Box(name + " fascia", p + new Vector3(0, 3.53f, -4.03f), new Vector3(9.2f, 1.12f, .38f), trim);
            Blocks.Box(name + " door header", p + new Vector3(0, 2.88f, -4.04f), new Vector3(2.2f, .2f, .24f), "F5EBDD");
            Blocks.Box(name + " door left", p + new Vector3(-1.08f, 1.65f, -4.04f), new Vector3(.12f, 2.25f, .24f), "F5EBDD");
            Blocks.Box(name + " door right", p + new Vector3(1.08f, 1.65f, -4.04f), new Vector3(.12f, 2.25f, .24f), "F5EBDD");
            Blocks.Box(name + " door", p + new Vector3(0, 1.4f, -4.0f), new Vector3(2.04f, 2.5f, .1f), trim);
            Blocks.Box(name + " door window", p + new Vector3(0, 1.75f, -4.06f), new Vector3(1.1f, .8f, .02f), "CFE3E8", false);
            foreach (float side in new[] { -1f, 1f })
            {
                Blocks.Box(name + " window pier", p + new Vector3(side * 4.37f, 1.7f, -4.04f), new Vector3(.26f, 2.5f, .25f), "F5EBDD");
                Blocks.Box(name + " window mullion", p + new Vector3(side * 2.75f, 1.7f, -4.08f), new Vector3(.09f, 2.45f, .16f), trim);
                Blocks.Glass(name + " window", p + new Vector3(side * 2.72f, 1.7f, -4.02f), new Vector3(3.18f, 2.45f, .06f), true);
                Blocks.Box(name + " curtain", p + new Vector3(side * 2.72f, 1.75f, -3.85f), new Vector3(3.1f, 2.35f, .04f), "F2E6D2", false);
                Blocks.Box(name + " window sill", p + new Vector3(side * 2.75f, .5f, -4.13f), new Vector3(3.3f, .13f, .3f), "F5EBDD");
            }
            Blocks.Box(name + " door handle", p + new Vector3(.72f, 1.35f, -4.1f), new Vector3(.08f, .27f, .08f), "E8D1A2", false);
            Blocks.Box(name + " awning", p + new Vector3(0, 3.03f, -4.52f), new Vector3(9.45f, .13f, 1.15f), "EFE5CD", false);
            Blocks.Box(name + " awning edge", p + new Vector3(0, 2.96f, -5.07f), new Vector3(9.45f, .16f, .09f), trim, false);
            Blocks.Label(name, p + new Vector3(0, 3.51f, -4.31f), .034f, "FFF8E9");
            if (name == "WILLOW CAFE")
            {
                Planter(p + new Vector3(-3.6f, 0, -5.15f));
                Planter(p + new Vector3(3.6f, 0, -5.15f));
            }
        }
        private static void StreetFurniture()
        {
            foreach (float z in new[] { -28f, -20f, 19f, 34f })
            {
                Tree(new Vector3(-7.1f, 0, z)); Tree(new Vector3(7.1f, 0, z));
            }
            Lamp(new Vector3(-6.8f, 0, -5.2f)); Lamp(new Vector3(6.8f, 0, 5.2f));
            Planter(new Vector3(-6.4f, 0, 17)); Planter(new Vector3(6.4f, 0, -14));
            Blocks.Box("Bus stop bench", new Vector3(-11.8f, .48f, -5.2f), new Vector3(2.3f, .16f, .57f), "B98765");
            Blocks.Box("Bus stop bench back", new Vector3(-11.8f, 1.05f, -5.43f), new Vector3(2.3f, .95f, .13f), "B98765");
            Blocks.Box("Bus stop roof", new Vector3(-11.8f, 2.62f, -5.2f), new Vector3(3.6f, .14f, 1.45f), "66877E");
            Blocks.Box("Bus stop post", new Vector3(-13.45f, 1.31f, -5.2f), new Vector3(.12f, 2.5f, .12f), "526B66");
            Blocks.Box("Bus stop post", new Vector3(-10.15f, 1.31f, -5.2f), new Vector3(.12f, 2.5f, .12f), "526B66");
            Blocks.Label("BUS STOP", new Vector3(-11.8f, 2.82f, -5.94f), .028f, "385247");
            Blocks.Box("Parked bus body", new Vector3(-15.5f, 1.08f, -1.5f), new Vector3(5.9f, 1.75f, 2.1f), "E7E1D2");
            Blocks.Box("Parked bus stripe", new Vector3(-15.5f, .85f, -2.57f), new Vector3(5.95f, .26f, .05f), "668C85", false);
            Blocks.Glass("Parked bus windows", new Vector3(-15.5f, 1.5f, -2.575f), new Vector3(5.35f, .62f, .055f), false);
            for (int side = -1; side <= 1; side += 2)
            {
                var wheel = Blocks.Cylinder("Bus wheel", new Vector3(-15.5f + side * 2f, .38f, -2.61f), new Vector3(.38f, .09f, .38f), "414946");
                wheel.transform.rotation = Quaternion.Euler(90, 0, 0);
            }
        }
        private static void Lamp(Vector3 p)
        {
            Blocks.Cylinder("Street lamp post", p + Vector3.up * 1.72f, new Vector3(.08f, 1.7f, .08f), "52635C");
            Blocks.Sphere("Street lamp globe", p + Vector3.up * 3.5f, new Vector3(.46f, .46f, .46f), "F5DFB0");
        }
        private static void Planter(Vector3 p)
        {
            Blocks.Box("Terracotta planter", p + Vector3.up * .3f, new Vector3(1.05f, .5f, .6f), "B48168");
            for (int i = -1; i <= 1; i++)
                Blocks.Sphere("Planter shrub", p + new Vector3(i * .3f, .7f, 0), new Vector3(.55f, .53f, .5f), "718D70");
        }
        private static void Tree(Vector3 p)
        {
            Blocks.Cylinder("Tree trunk", p + Vector3.up * 1.2f, new Vector3(.2f, 1.2f, .2f), "957C5C");
            Blocks.Sphere("Tree canopy", p + Vector3.up * 3, new Vector3(2.4f, 2.8f, 2.4f), "86A27A");
        }
    }
}
