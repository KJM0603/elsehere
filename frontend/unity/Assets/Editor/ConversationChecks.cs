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
            var cafe = new Vector3(-10.5f, 0, 9);
            Check(!TownWorld.IsInsidePlace(cafe + new Vector3(0, 0, -4.2f), cafe), "cafe talk does not start through the exterior window");
            Check(TownWorld.IsInsidePlace(cafe + new Vector3(0, 0, -2), cafe), "cafe talk starts after entering the doorway");
            Check(!TownWorld.IsInsidePlace(cafe + new Vector3(4.5f, 0, -2), cafe), "adjacent sidewalk is not the cafe interior");
            c = New("Cafe"); Say(c, "nonsense repeated"); Check(!c.Success && c.Item == "", "unknown input does not advance");
            Check(!c.Finish().success, "early exit is not success");
            c.Begin("Cafe", Difficulty.Immersion); Check(c.Recommend().words.Length == 0 && c.Recommend().sentence == "", "immersion hides hints");
            c.Begin("Cafe", Difficulty.Advanced); Check(c.Recommend().sentence == "" && c.Recommend().meaning == "", "advanced hides sentence and translation");
            VerifyCafeDoorway(cafe);
            Debug.Log("PROTOTYPE_TESTS_OK checks=" + checks);
        }
        private static void VerifyCafeDoorway(Vector3 cafe)
        {
            var world = new TownWorld();
            world.Create();
            Physics.SyncTransforms();
            foreach (float height in new[] { .45f, 1.45f })
                Check(!Physics.Raycast(cafe + new Vector3(0, height, -5.3f), Vector3.forward, 1.8f),
                    "cafe doorway has no collider at player height " + height);
            Check(Physics.Raycast(cafe + new Vector3(2.3f, 1.45f, -5.3f), Vector3.forward, 1.8f),
                "cafe window remains solid beside the doorway");
            world.Player.enabled = false;
            world.Player.transform.position = cafe + new Vector3(0, .3f, -5.3f);
            world.Player.enabled = true;
            for (int i = 0; i < 25; i++)
                world.Player.Move(new Vector3(0, -.02f, .15f));
            Check(world.Player.transform.position.z > cafe.z - 2f &&
                  TownWorld.IsInsidePlace(world.Player.transform.position, cafe),
                "character controller walks through cafe entrance into the room");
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
