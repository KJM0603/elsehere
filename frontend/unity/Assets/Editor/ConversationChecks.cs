using System;
using UnityEngine;

namespace LanguageTown.Editor
{
    public static class ConversationChecks
    {
        private static int checks;
        public static void Run()
        {
            checks = 0;
            var c = New("Cafe");
            Check(!c.Submit("latte", "test"), "unsolicited text must not submit");
            c.StartListening(); c.SetPartial("latte");
            Check(c.Turns.Count == 1 && c.Item == "", "partial transcript must not mutate conversation");
            Check(!c.Submit(" ", "test") && c.Phase == TalkPhase.Ready, "empty transcript recovers");
            Say(c, "I'd like a latte"); Check(c.Item == "latte" && c.Option == "", "order remembered");
            Say(c, "Where is the airport?"); Check(c.Item == "latte" && c.Stage == "order", "off-topic preserves order");
            Say(c, "Hot, please."); Say(c, "For here."); Check(c.Stage == "confirm", "complete slots require confirmation");
            Say(c, "No, change it"); Check(c.Item == "" && c.Stage == "order", "correction resets slots");
            Say(c, "Iced tea to go"); Say(c, "yes"); Check(!c.Success, "confirmation alone is not payment");
            Say(c, "card"); Check(c.Success, "cafe completes after payment");
            Check(c.Recommend().words.Length == 0, "completed scenario hides stale hints");
            Check(!c.StartListening(), "finished session rejects speech");
            var r = c.Finish(); Check(r.success && r.userTurns == 8, "report counts only final turns");
            Check(ReferenceEquals(r, c.Finish()), "finish is idempotent");
            c = New("Restaurant"); Say(c, "vegetarian pasta and water"); Say(c, "yes"); Say(c, "cash"); Check(c.Success, "restaurant scenario");
            c = New("Airport"); Say(c, "London, one bag, window seat"); Say(c, "yes"); Say(c, "B12"); Check(c.Success, "airport scenario");
            c = New("Street"); Check(c.Stage == "directions" && c.Npc.Contains("Alex"), "street encounter starts with a passerby");
            Check(c.Recommend().sentence.Contains("cafe"), "street directions hint");
            Say(c, "I am not sure"); Check(!c.Success && c.Stage == "directions", "unclear directions do not complete");
            Say(c, "The cafe is across the square on your left."); Check(c.Success && c.Stage == "complete", "street directions complete");
            Check(c.Finish().location == "Street", "street encounter is reported");
            Check(TownWorld.WithinStreetEncounterRange(Vector3.zero, new Vector3(2, 4, 0), 2.6f), "street encounter uses horizontal proximity");
            Check(!TownWorld.WithinStreetEncounterRange(Vector3.zero, new Vector3(3, 0, 0), 2.6f), "distant walker does not interrupt");
            Check(TownWorld.CanOfferStreetEncounter(true, true, false, 10, 9, Vector3.zero, new Vector3(2, 0, 0)), "nearby walker may invite");
            Check(!TownWorld.CanOfferStreetEncounter(false, true, false, 10, 9, Vector3.zero, new Vector3(2, 0, 0)), "muted invitations stay off");
            Check(!TownWorld.CanOfferStreetEncounter(true, false, false, 10, 9, Vector3.zero, new Vector3(2, 0, 0)), "walker must leave and return before inviting again");
            Check(!TownWorld.CanOfferStreetEncounter(true, true, true, 10, 9, Vector3.zero, new Vector3(2, 0, 0)), "active invitation does not repeat");
            Check(!TownWorld.CanOfferStreetEncounter(true, true, false, 8, 9, Vector3.zero, new Vector3(2, 0, 0)), "cooldown blocks early invitation");
            c = New("Taxi"); Check(c.Npc.Contains("Joe") && c.Recommend().sentence.Contains("airport"), "taxi driver asks for a destination");
            Say(c, "Where is the bank?"); Check(!c.Success && c.Stage == "order", "taxi off-topic keeps waiting for a destination");
            Say(c, "To the airport, please."); Check(c.Stage == "confirm" && c.TaxiDestination == "Airport", "taxi destination needs confirmation");
            Say(c, "No, actually"); Check(c.Stage == "order" && c.TaxiDestination == "", "taxi destination can be changed");
            Say(c, "Olive Kitchen, please"); Say(c, "Yes, that's right."); Check(c.Success && c.TaxiDestination == "Restaurant", "taxi confirms the restaurant");
            Check(c.Finish().location == "Taxi", "taxi ride is reported");
            Check(Lexicon.Find("Cafe chair seat").Ko == "의자" && Lexicon.Find("Home armchair base").En == "armchair", "centre dot names chairs");
            Check(Lexicon.Find("Parked bus windows").En == "bus" && Lexicon.Find("Taxi wheel").En == "wheel", "specific names win over generic parts");
            Check(Lexicon.Find("Player avatar torso") == null && Lexicon.Find("") == null, "unnamed objects show nothing");
            var snapped = HomeDecor.Clamp(9.13f, -.13f, 11, 10);
            Check(Mathf.Approximately(snapped.x, 4.8f) && Mathf.Approximately(snapped.y, -.25f), "furniture snaps to the grid inside the room");
            var style = new AvatarStyle();
            Check(AvatarWardrobe.Set(style, "top:4f7a65") && style.top == "4F7A65", "avatar colour is stored");
            Check(!AvatarWardrobe.Set(style, "top:red") && !AvatarWardrobe.Set(style, "hat:crown") && AvatarWardrobe.Set(style, "hat:cap"), "avatar rejects unknown values");
            c = New("Cafe"); Say(c, "nonsense repeated"); Check(!c.Success && c.Item == "", "unknown input does not advance");
            Check(!c.Finish().success, "early exit is not success");
            c.Begin("Cafe", Difficulty.Immersion); Check(c.Recommend().words.Length == 0 && c.Recommend().sentence == "", "immersion hides hints");
            c.Begin("Cafe", Difficulty.Advanced); Check(c.Recommend().sentence == "" && c.Recommend().meaning == "", "advanced hides sentence and translation");
            VerifyWorld();
            Debug.Log("PROTOTYPE_TESTS_OK checks=" + checks);
        }
        private static void VerifyWorld()
        {
            var world = new TownWorld();
            world.Create();
            Physics.SyncTransforms();
            var cafe = world.Places["Cafe"];
            Check(Physics.Raycast(cafe.TownStop + new Vector3(0, 1.2f, -5.3f), Vector3.forward, 1.8f), "cafe front door is closed");
            Place(world, cafe.DoorPoint);
            Check(world.Action.Kind == "enter" && world.Action.Target == "Cafe", "door offers to enter");
            Check(world.Enter("Cafe") && world.Space == "Cafe" && cafe.Contains(world.Player.transform.position), "door moves the player to the cafe room");
            world.UpdateAction(); Check(world.Action.Kind == "", "interior start point is clear of the exit");
            Place(world, cafe.TalkPoint);
            Check(world.Action.Kind == "talk" && world.Action.Target == "Cafe", "counter offers to talk to Mia");
            Place(world, cafe.ExitPoint);
            Check(world.Action.Kind == "exit", "interior door offers to leave");
            Check(world.Exit() && world.Space == "Town" && Vector3.Distance(world.Player.transform.position, cafe.OutsideSpawn) < .5f, "leaving returns to the cafe door");
            var chair = world.Seats.Find(seat => seat.Space == "Cafe");
            world.Enter("Cafe"); Place(world, chair.StandPoint);
            Check(world.Action.Kind == "sit", "a nearby chair can be used");
            world.SitDown(world.Action.Seat); world.UpdateAction();
            Check(world.Sitting && world.Action.Kind == "stand", "seated player can stand up");
            world.StandUp(); Check(!world.Sitting, "standing releases the seat");
            world.Travel("Town");
            Check(world.StartRide("Airport") && world.Riding, "taxi ride starts");
            for (int i = 0; i < 400 && world.Riding; i++) world.TickRide(.05f);
            Check(!world.Riding && world.Space == "Town" &&
                  Vector3.Distance(world.Player.transform.position, world.Places["Airport"].DoorPoint) < 3, "taxi drops the player at the airport door");
            world.Enter("Home");
            int count = world.Decor.Layout.items.Count;
            Check(world.Decor.Add("plant") && world.Decor.Holding == "plant", "a new plant follows the centre dot");
            world.Decor.Cancel(); Check(world.Decor.Layout.items.Count == count && world.Decor.Holding == "", "cancelling a new item removes it");
        }
        private static void Place(TownWorld world, Vector3 point)
        {
            world.Player.enabled = false;
            world.Player.transform.position = new Vector3(point.x, point.y + .3f, point.z);
            world.Player.enabled = true;
            world.UpdateAction();
        }
        private static Conversation New(string location) { var c = new Conversation(); c.Begin(location, Difficulty.Beginner); c.NpcFinished(); return c; }
        private static void Say(Conversation c, string text)
        {
            Check(c.StartListening(), "start listening"); Check(c.Submit(text, "test"), "submit");
            Check(!c.StartListening(), "processing blocks input");
            c.Speak(c.Advance(text)); Check(!c.StartListening(), "npc blocks input"); c.NpcFinished();
        }
        private static void Check(bool value, string message) { checks++; if (!value) throw new Exception("FAILED: " + message); }
    }
}
