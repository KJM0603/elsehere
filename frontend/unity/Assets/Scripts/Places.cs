using System.Collections.Generic;
using UnityEngine;

namespace LanguageTown
{
    public sealed class Seat
    {
        public readonly Vector3 Position; // top of the seat cushion
        public readonly float Yaw;        // direction the sitter faces
        public readonly string Space, Name;
        public Seat(Vector3 position, float yaw, string space, string name) { Position = position; Yaw = yaw; Space = space; Name = name; }
        public Vector3 StandPoint { get { return Position + Quaternion.Euler(0, Yaw, 0) * new Vector3(.85f, 0, 0); } }
    }

    // An enterable building: a closed facade in town and a separate interior room far from the street.
    public sealed class Place
    {
        public string Id, Title, HostName;
        public Vector3 TownStop, Origin, Spawn, ExitPoint, TalkPoint, HostSpot;
        public float Width, Depth;
        public Transform Host;
        public readonly List<Renderer> Walls = new List<Renderer>();
        public Renderer Floor;
        public Vector3 DoorPoint { get { return TownStop + new Vector3(0, 0, -4.55f); } }
        public Vector3 OutsideSpawn { get { return TownStop + new Vector3(0, .3f, -4.75f); } }
        public bool Contains(Vector3 p)
        {
            return Mathf.Abs(p.x - Origin.x) < Width / 2 && Mathf.Abs(p.z - Origin.z) < Depth / 2 && p.y > Origin.y - 2 && p.y < Origin.y + 8;
        }
    }

    public static class Interiors
    {
        public static Place Cafe(Vector3 stop, List<Seat> seats)
        {
            var o = new Vector3(0, 0, 300);
            var place = Room("Cafe", "Willow Cafe", stop, o, 12, 10, 3.8f, "EADFCB", "C9AA86", "476956");
            for (int x = -5; x <= 5; x += 2) Blocks.Box("Cafe floor seam", o + new Vector3(x, .01f, 0), new Vector3(.025f, .008f, 9.6f), "A9896D", false);
            Blocks.Box("Cafe entrance rug", o + new Vector3(0, .02f, -3.9f), new Vector3(1.9f, .03f, 1.2f), "7B9B86", false);
            Counter(place, "Cafe counter", new Vector3(0, 0, 2.4f), 4.2f, "8B694F", "E8D8B8");
            for (int i = -1; i <= 1; i++) Blocks.Box("Cafe counter slat", o + new Vector3(i * 1.15f, .57f, 1.9f), new Vector3(.07f, .85f, .055f), "C8A37E", false);
            Blocks.Box("Cafe menu board", o + new Vector3(0, 2.55f, 4.8f), new Vector3(3.6f, 1.25f, .12f), "385146", false);
            Blocks.Label("COFFEE  ·  TEA  ·  LATTE", o + new Vector3(0, 2.6f, 4.72f), .027f, "F7EBD3");
            Blocks.Box("Cafe coffee machine", o + new Vector3(-1.3f, 1.5f, 2.6f), new Vector3(.62f, .58f, .42f), "B7C4B8");
            Blocks.Cylinder("Cafe cup", o + new Vector3(.7f, 1.33f, 2.3f), new Vector3(.11f, .16f, .11f), "F9F3E7", false);
            Blocks.Cylinder("Cafe cup", o + new Vector3(.95f, 1.33f, 2.45f), new Vector3(.11f, .16f, .11f), "F9F3E7", false);
            foreach (float side in new[] { -1f, 1f })
            {
                TableSet("Cafe", "Cafe", o + new Vector3(side * 3.4f, 0, -.6f), "EAD8B5", "8AAB93", seats);
                Blocks.Box("Cafe pendant cord", o + new Vector3(side * 3.4f, 3.45f, -.6f), new Vector3(.035f, .7f, .035f), "6C6558", false);
                Blocks.Sphere("Cafe pendant shade", o + new Vector3(side * 3.4f, 3.05f, -.6f), new Vector3(.55f, .28f, .55f), "F3D9A8");
                Plant("Cafe plant", o + new Vector3(side * 5.3f, 0, 4.2f));
            }
            Blocks.Box("Cafe shelf", o + new Vector3(4.1f, 2.15f, 4.75f), new Vector3(1.8f, .13f, .42f), "AD8867");
            for (int i = 0; i < 3; i++) Blocks.Cylinder("Cafe shelf jar", o + new Vector3(3.6f + i * .48f, 2.38f, 4.7f), new Vector3(.15f, .2f, .15f), i == 1 ? "B8C7A9" : "E3C6A1", false);
            Host(place, "MIA", "537965", new Vector3(0, 0, 3.4f));
            return place;
        }
        public static Place Restaurant(Vector3 stop, List<Seat> seats)
        {
            var o = new Vector3(60, 0, 300);
            var place = Room("Restaurant", "Olive Kitchen", stop, o, 14, 11, 3.8f, "F0E1D2", "B98F6A", "805E4F");
            Counter(place, "Restaurant counter", new Vector3(0, 0, 2.9f), 4.6f, "805E4F", "F2E4CF");
            Blocks.Box("Restaurant menu board", o + new Vector3(0, 2.55f, 5.3f), new Vector3(4.2f, 1.2f, .12f), "5A3F35", false);
            Blocks.Label("PASTA  ·  SALAD  ·  SOUP", o + new Vector3(0, 2.6f, 5.22f), .027f, "F9EBD6");
            foreach (float side in new[] { -1f, 1f })
                foreach (float z in new[] { .2f, -3.4f })
                {
                    TableSet("Restaurant", "Restaurant", o + new Vector3(side * 4.4f, 0, z), "F4EAD9", "C27F5E", seats);
                    Blocks.Sphere("Restaurant pendant shade", o + new Vector3(side * 4.4f, 3.1f, z), new Vector3(.5f, .26f, .5f), "F7D7A1");
                }
            Plant("Restaurant plant", o + new Vector3(-6.3f, 0, 4.7f)); Plant("Restaurant plant", o + new Vector3(6.3f, 0, 4.7f));
            Host(place, "LEO", "BF795E", new Vector3(0, 0, 3.9f));
            return place;
        }
        public static Place Airport(Vector3 stop, List<Seat> seats)
        {
            var o = new Vector3(120, 0, 300);
            var place = Room("Airport", "Departures", stop, o, 18, 12, 5f, "E4EBEE", "C9CFCF", "557489");
            Counter(place, "Check-in counter", new Vector3(0, 0, 2.9f), 6, "557489", "EEF2F2");
            Blocks.Box("Departure board", o + new Vector3(0, 3.4f, 5.8f), new Vector3(7.2f, 1.7f, .12f), "2E3E4A", false);
            Blocks.Label("DEPARTURES", o + new Vector3(0, 3.85f, 5.72f), .03f, "F6D98A");
            Blocks.Label("LONDON  B12   SEOUL  C4   PARIS  A7", o + new Vector3(0, 3.2f, 5.72f), .022f, "E8F0F2");
            Blocks.Cylinder("Airport clock", o + new Vector3(6.5f, 3.6f, 5.88f), new Vector3(.9f, .04f, .9f), "F7F4EC", false).transform.rotation = Quaternion.Euler(90, 0, 0);
            foreach (float side in new[] { -1f, 1f })
            {
                for (int i = 0; i < 4; i++)
                {
                    var p = o + new Vector3(side * (4.6f + i * .8f), 0, -2.2f);
                    Blocks.Box("Waiting seat", p + new Vector3(0, .45f, 0), new Vector3(.7f, .12f, .6f), "5F7E92");
                    Blocks.Box("Waiting seat back", p + new Vector3(0, .78f, -.32f), new Vector3(.7f, .6f, .1f), "5F7E92");
                    seats.Add(new Seat(p + new Vector3(0, .51f, 0), 0, "Airport", "Seat"));
                }
                Blocks.Box("Airport window", o + new Vector3(side * 8.83f, 2.6f, -.5f), new Vector3(.05f, 2.8f, 6), "BFD9E4", false);
                Blocks.Box("Suitcase", o + new Vector3(side * 2.4f, .4f, 1.6f), new Vector3(.45f, .7f, .28f), side < 0 ? "C27F5E" : "4F7A65");
            }
            Host(place, "SAM", "53778D", new Vector3(0, 0, 3.9f));
            return place;
        }
        public static Place Home(Vector3 stop)
        {
            var o = new Vector3(180, 0, 300);
            var place = Room("Home", "My Home", stop, o, 11, 10, 3.4f, "E7D9C6", "B98F6A", "946D63");
            Blocks.Box("Journal desk", o + new Vector3(4.95f, .75f, 1.5f), new Vector3(.9f, .08f, 1.6f), "8E6B50");
            Blocks.Box("Journal desk legs", o + new Vector3(4.95f, .37f, 1.5f), new Vector3(.8f, .7f, 1.4f), "7A5B45");
            Blocks.Box("Journal notebook", o + new Vector3(4.9f, .81f, 1.4f), new Vector3(.32f, .04f, .44f), "4F7A65", false);
            Blocks.Box("Wall mirror", o + new Vector3(-5.42f, 1.55f, 1.5f), new Vector3(.05f, 1.7f, .9f), "D9E6EA", false);
            Blocks.Box("Wall mirror frame", o + new Vector3(-5.45f, 1.55f, 1.5f), new Vector3(.04f, 1.85f, 1.05f), "946D63", false);
            return place;
        }

        private static Place Room(string id, string title, Vector3 stop, Vector3 o, float w, float d, float h, string wall, string floor, string trim)
        {
            var place = new Place { Id = id, Title = title, TownStop = stop, Origin = o, Width = w, Depth = d,
                Spawn = o + new Vector3(0, .3f, -d / 2 + 2.6f), ExitPoint = o + new Vector3(0, 0, -d / 2 + .55f) };
            place.Floor = Blocks.Box(title + " floor", o + new Vector3(0, -.085f, 0), new Vector3(w, .17f, d), floor).GetComponent<Renderer>();
            place.Walls.Add(Blocks.Box(title + " back wall", o + new Vector3(0, h / 2, d / 2), new Vector3(w, h, .3f), wall).GetComponent<Renderer>());
            place.Walls.Add(Blocks.Box(title + " front wall", o + new Vector3(0, h / 2, -d / 2), new Vector3(w, h, .3f), wall).GetComponent<Renderer>());
            place.Walls.Add(Blocks.Box(title + " west wall", o + new Vector3(-w / 2, h / 2, 0), new Vector3(.3f, h, d), wall).GetComponent<Renderer>());
            place.Walls.Add(Blocks.Box(title + " east wall", o + new Vector3(w / 2, h / 2, 0), new Vector3(.3f, h, d), wall).GetComponent<Renderer>());
            Blocks.Box(title + " ceiling", o + new Vector3(0, h + .1f, 0), new Vector3(w + .3f, .2f, d + .3f), "F6F1E7");
            Blocks.Box(title + " exit door", o + new Vector3(0, 1.15f, -d / 2 + .17f), new Vector3(1.3f, 2.3f, .05f), trim, false);
            Blocks.Box(title + " door handle", o + new Vector3(.45f, 1.1f, -d / 2 + .22f), new Vector3(.07f, .25f, .07f), "E8D1A2", false);
            Blocks.Label("EXIT", o + new Vector3(0, 2.55f, -d / 2 + .18f), .025f, trim, 180);
            foreach (float side in new[] { -1f, 1f })
                Blocks.Box(title + " window", o + new Vector3(side * w / 4, 1.95f, d / 2 - .17f), new Vector3(1.6f, 1.2f, .05f), "CFE3E8", false);
            return place;
        }
        private static void Counter(Place place, string name, Vector3 local, float width, string body, string top)
        {
            Blocks.Box(name, place.Origin + local + new Vector3(0, .55f, 0), new Vector3(width, 1.1f, .95f), body);
            Blocks.Box(name + " top", place.Origin + local + new Vector3(0, 1.14f, 0), new Vector3(width + .25f, .12f, 1.16f), top);
            place.TalkPoint = place.Origin + local + new Vector3(0, 0, -1.25f);
        }
        private static void Host(Place place, string name, string color, Vector3 local)
        {
            place.HostSpot = place.Origin + local;
            place.HostName = name;
            place.Host = Blocks.Person(place.HostSpot, name, color);
            place.Host.rotation = Quaternion.Euler(0, 0, 0);
        }
        // A table with one chair on each side; both chairs face the table.
        private static void TableSet(string prefix, string space, Vector3 t, string top, string chair, List<Seat> seats)
        {
            Blocks.Cylinder(prefix + " table top", t + Vector3.up * .76f, new Vector3(.95f, .08f, .95f), top);
            Blocks.Box(prefix + " table pedestal", t + Vector3.up * .38f, new Vector3(.14f, .72f, .14f), "6A7568");
            foreach (float side in new[] { -1f, 1f })
            {
                Blocks.Box(prefix + " chair seat", t + new Vector3(0, .47f, side * 1.0f), new Vector3(.75f, .13f, .65f), chair);
                Blocks.Box(prefix + " chair back", t + new Vector3(0, .82f, side * 1.32f), new Vector3(.75f, .68f, .1f), chair);
                seats.Add(new Seat(t + new Vector3(0, .54f, side * 1.0f), side < 0 ? 0 : 180, space, "Chair"));
            }
        }
        private static void Plant(string name, Vector3 p)
        {
            Blocks.Cylinder(name + " pot", p + Vector3.up * .3f, new Vector3(.55f, .3f, .55f), "B48168");
            Blocks.Sphere(name + " leaves", p + Vector3.up * .95f, new Vector3(.8f, .9f, .8f), "718D70");
        }
    }
}
