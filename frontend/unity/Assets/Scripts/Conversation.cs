using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace LanguageTown
{
    public enum Difficulty { Beginner, Intermediate, Advanced, Immersion }
    public enum TalkPhase { Idle, NpcSpeaking, Ready, Listening, Processing, Finished }

    [Serializable] public class Turn
    {
        public string role, text, source;
        public double latencyMs;
        public Turn(string role, string text, string source = "local", double latencyMs = 0)
        { this.role = role; this.text = text; this.source = source; this.latencyMs = latencyMs; }
    }

    [Serializable] public class Hint
    {
        public string[] words = new string[0];
        public string sentence = "", meaning = "";
    }

    [Serializable] public class SessionReport
    {
        public string id, location, npc, difficulty, startedAt, endedAt, feedback;
        public bool success;
        public int userTurns;
        public double durationSeconds, averageLatencyMs;
        public string[] practicedExpressions;
        public Turn[] turns;
        public string assessment = "Practice feedback only. Pronunciation was not evaluated.";
    }

    public sealed class Conversation
    {
        public string Location { get; private set; }
        public string Npc { get; private set; }
        public Difficulty Level { get; private set; }
        public TalkPhase Phase { get; private set; } = TalkPhase.Idle;
        public string Item { get; private set; } = "";
        public string Option { get; private set; } = "";
        public string Service { get; private set; } = "";
        public string Stage { get; private set; } = "order";
        public string Partial { get; private set; } = "";
        public bool Success { get; private set; }
        public readonly List<Turn> Turns = new List<Turn>();
        public readonly HashSet<string> Practiced = new HashSet<string>();
        private DateTime started;
        private string id;
        private SessionReport report;

        public void Begin(string location, Difficulty level)
        {
            if (location != "Cafe" && location != "Restaurant" && location != "Airport" && location != "Street" && location != "Taxi")
                throw new ArgumentException("Unknown scenario");
            Location = location; Level = level; Npc = location == "Cafe" ? "Mia · Barista" :
                location == "Restaurant" ? "Leo · Waiter" : location == "Airport" ? "Sam · Check-in agent" :
                location == "Taxi" ? "Joe · Taxi driver" : "Alex · Passerby";
            Item = Option = Service = Partial = ""; Stage = location == "Street" ? "directions" : "order"; Success = false;
            Turns.Clear(); Practiced.Clear(); report = null;
            started = DateTime.UtcNow; id = Guid.NewGuid().ToString("N");
            Speak(location == "Cafe" ? "Welcome to Willow Cafe! What can I get for you?" :
                location == "Restaurant" ? "Welcome! We have pasta, salad and soup. What would you like?" :
                location == "Airport" ? "Hello! Where are you flying today? You can fly to London, Seoul or Paris." :
                location == "Taxi" ? "Hi there! Where would you like to go? I can take you to Willow Cafe, Olive Kitchen, the airport or your home." :
                "Excuse me! I'm looking for Willow Cafe. Could you tell me how to get there?");
        }

        // The place id the taxi drives to once the passenger confirms the destination.
        public string TaxiDestination { get { return Item == "Willow Cafe" ? "Cafe" : Item == "Olive Kitchen" ? "Restaurant" : Item == "the airport" ? "Airport" : Item == "your home" ? "Home" : ""; } }

        public void NpcFinished() { if (Phase == TalkPhase.NpcSpeaking) Phase = Success ? TalkPhase.Finished : TalkPhase.Ready; }
        public bool StartListening()
        {
            if (Phase != TalkPhase.Ready || Turns.Count >= 120) return false;
            Partial = ""; Phase = TalkPhase.Listening; return true;
        }
        public void SetPartial(string text) { if (Phase == TalkPhase.Listening) Partial = Limit(text); }
        public void CancelListening() { if (Phase == TalkPhase.Listening) { Partial = ""; Phase = TalkPhase.Ready; } }
        public bool Submit(string text, string source)
        {
            if (Phase != TalkPhase.Listening) return false;
            text = Limit(text).Trim();
            if (text.Length == 0) { CancelListening(); return false; }
            Partial = text; Turns.Add(new Turn("user", text, source)); Phase = TalkPhase.Processing;
            foreach (var phrase in new[] { "i'd like", "could you", "please", "for here", "to go", "to the", "thank you" })
                if (text.ToLowerInvariant().Contains(phrase)) Practiced.Add(phrase);
            return true;
        }

        // The local state owns goal completion; an external model only phrases the response.
        public string Advance(string text)
        {
            if (Phase != TalkPhase.Processing) throw new InvalidOperationException("No submitted turn");
            var t = text.ToLowerInvariant().Replace('’', '\'');
            if (Location == "Street")
            {
                if (Has(t, "fuck|shit|idiot")) return "Please be respectful. " + Prompt();
                if (Has(t, "caf[eé]|willow") && Has(t, "left|right|straight|across|near|behind|next to|over there|turn|walk|go"))
                {
                    Stage = "complete"; Success = true;
                    return "Oh, I see it now! Thanks for your help. Have a lovely day!";
                }
                return "Sorry, I didn't catch the directions. " + Prompt();
            }
            if (Location == "Taxi") return AdvanceTaxi(t);
            if (Has(t, "airport|hospital|bank|where") && Location != "Airport")
                return "The airport is across the square. The bank and hospital are not open yet. " + Prompt();
            if (Has(t, "menu|recommend|help|what.*have"))
                return Location == "Cafe" ? "Our latte is warm and creamy. We also have tea and coffee. " + Prompt() :
                    Location == "Restaurant" ? "Try our pasta, or a vegetarian salad. " + Prompt() :
                    "You can check in for London, Seoul or Paris. " + Prompt();
            if (Has(t, "fuck|shit|idiot")) return "Let's keep our conversation respectful. " + Prompt();
            if (Stage == "confirm")
            {
                if (Has(t, "no|change|instead|actually"))
                { Stage = "order"; Item = Option = Service = ""; return "Of course. Let's start your request again. " + Prompt(); }
                if (!Has(t, "yes|correct|right|sure|okay|ok|confirm")) return "Please say yes to confirm, or no to change it. " + Summary();
                Stage = "payment";
                return Location == "Airport" ? "Checked in! Your gate is B12. Please tell me your gate to finish." :
                    "Great. That will be " + (Location == "Cafe" ? "$5" : "$12") + ". Will you pay by cash or card?";
            }
            if (Stage == "payment")
            {
                if (Location == "Airport" ? !Has(t, "b\\s*12|b\\s*twelve") : !Has(t, "cash|card"))
                    return Location == "Airport" ? "Your gate is B12. Which gate will you go to?" : "Cash or card, please?";
                Stage = "complete"; Success = true;
                return Location == "Airport" ? "That's right, gate B12. Have a wonderful flight!" :
                    "Thank you! Your " + Item + (Location == "Cafe" ? " will be ready at the pickup counter. Enjoy!" : " will be at your table soon. Enjoy your meal!");
            }
            if (Location == "Cafe")
            {
                var item = Match(t, "latte|tea|coffee"); if (item != "") Item = item;
                if (Has(t, "hot|warm")) Option = "hot"; else if (Has(t, "iced|cold")) Option = "iced";
                if (Has(t, "for here|here|dine in")) Service = "for here"; else if (Has(t, "to go|takeaway|take away")) Service = "to go";
            }
            else if (Location == "Restaurant")
            {
                var item = Match(t, "pasta|salad|soup"); if (item != "") Item = item;
                if (Has(t, "vegetarian|no meat")) Option = "vegetarian"; else if (Has(t, "regular|standard|with meat")) Option = "regular";
                if (Has(t, "water")) Service = "water"; else if (Has(t, "juice")) Service = "juice";
            }
            else
            {
                var item = Match(t, "london|seoul|paris"); if (item != "") Item = item;
                if (Has(t, "no bags|no bag|zero|none|carry.on only")) Option = "no checked bags";
                else if (Has(t, "one|1")) Option = "one checked bag";
                else if (Has(t, "two|2")) Option = "two checked bags";
                if (Has(t, "window")) Service = "window"; else if (Has(t, "aisle")) Service = "aisle";
            }
            if (Item != "" && Option != "" && Service != "") { Stage = "confirm"; return Summary() + " Is that correct?"; }
            return Prompt();
        }

        private string AdvanceTaxi(string t)
        {
            if (Has(t, "fuck|shit|idiot")) return "Let's keep it friendly. " + Prompt();
            if (Stage == "confirm")
            {
                if (Has(t, "no|change|instead|actually|wrong"))
                { Stage = "order"; Item = ""; return "No problem. " + Prompt(); }
                if (!Has(t, "yes|correct|right|sure|okay|ok|please|let's go")) return "Please say yes to go, or no to change it. " + Prompt();
                Stage = "complete"; Success = true;
                return "Great! Please fasten your seatbelt. Here we go to " + Item + ".";
            }
            if (Has(t, "where|what.*places|help|options")) return "I can take you to Willow Cafe, Olive Kitchen, the airport or your home. " + Prompt();
            string destination = Has(t, "airport|departures|flight|fly|plane") ? "the airport" :
                Has(t, "caf[eé]|willow|coffee") ? "Willow Cafe" :
                Has(t, "restaurant|olive|kitchen|pasta|dinner|lunch") ? "Olive Kitchen" :
                Has(t, "home|house") ? "your home" : "";
            if (destination == "") return "Sorry, where to? " + Prompt();
            Item = destination; Stage = "confirm";
            return "To " + Item + "? That will be $8. Is that right?";
        }

        public string Prompt()
        {
            if (Location == "Street") return "Where is Willow Cafe? Is it across the square on the left?";
            if (Location == "Taxi") return Stage == "confirm" ? "To " + Item + "? Is that right?" : "Where would you like to go?";
            if (Stage == "confirm") return Summary() + " Is that correct?";
            if (Stage == "payment") return Location == "Airport" ? "Which gate will you go to?" : "Will you pay by cash or card?";
            if (Location == "Cafe") return Item == "" ? "Would you like a latte, tea or coffee?" : Option == "" ? "Hot or iced?" : "For here or to go?";
            if (Location == "Restaurant") return Item == "" ? "Would you like pasta, salad or soup?" : Option == "" ? "Vegetarian or regular?" : "Would you like water or juice?";
            return Item == "" ? "Are you flying to London, Seoul or Paris?" : Option == "" ? "How many bags will you check in: zero, one or two?" : "Would you prefer a window or aisle seat?";
        }
        public string Summary()
        {
            if (Location == "Street") return "Help Alex find Willow Cafe.";
            if (Location == "Taxi") return "Tell the driver where to go. Destination: " + (Item == "" ? "not chosen" : Item) + ".";
            return "Your request: " + Item + ", " + Option + ", " + Service + ".";
        }
        public void Speak(string text, string source = "local", double latencyMs = 0)
        { Turns.Add(new Turn("assistant", Limit(text), source, latencyMs)); Phase = TalkPhase.NpcSpeaking; }

        public Hint Recommend()
        {
            if (Level == Difficulty.Immersion || Success) return new Hint();
            var h = new Hint();
            if (Location == "Street") h = Make("across the square,on your left,cafe", "The cafe is across the square on your left.", "카페는 광장 건너편 왼쪽에 있어요.");
            else if (Location == "Taxi") h = Stage == "confirm" ? Make("yes,that's right,let's go", "Yes, that's right. Thank you.", "네, 맞아요. 감사합니다.") :
                Make("to the airport,please,Willow Cafe", "To the airport, please.", "공항으로 가 주세요.");
            else if (Stage == "confirm") h = Make("correct,change,confirm", "Yes, that's correct. Thank you.", "네, 맞아요. 감사합니다.");
            else if (Stage == "payment") h = Location == "Airport" ? Make("gate,B12,flight", "My gate is B12. Thank you!", "제 탑승구는 B12입니다. 감사합니다!") :
                Make("card,cash,pay", "I'd like to pay by card, please.", "카드로 결제하고 싶어요.");
            else if (Location == "Cafe")
            {
                if (Item == "") h = Has(Partial.ToLowerInvariant(), "warm|hot") ? Make("latte,tea,warm", "Could I have a hot latte, please?", "따뜻한 라테 한 잔 주세요.") :
                    Make("latte,coffee,recommend", "I'd like a latte, please.", "라테 한 잔 주세요.");
                else if (Option == "") h = Make("hot,iced,warm", "Hot, please.", "따뜻한 것으로 주세요.");
                else h = Make("for here,to go,takeaway", "For here, please.", "매장에서 먹을게요.");
            }
            else if (Location == "Restaurant") h = Item == "" ? Make("pasta,salad,soup", "I'd like the pasta, please.", "파스타로 주세요.") :
                Option == "" ? Make("vegetarian,regular,without", "Vegetarian, please.", "채식으로 주세요.") : Make("water,juice,glass", "Could I have some water?", "물 좀 주시겠어요?");
            else h = Item == "" ? Make("flying,London,destination", "I'm flying to London.", "런던으로 갑니다.") :
                Option == "" ? Make("one bag,check in,carry-on", "I have one bag to check in.", "부칠 가방이 하나 있어요.") :
                Make("window,aisle,seat", "A window seat, please.", "창가 좌석으로 주세요.");
            if (Level != Difficulty.Beginner) h.meaning = "";
            if (Level == Difficulty.Advanced) { h.sentence = ""; h.words = new[] { h.words[0] }; }
            return h;
        }
        public SessionReport Finish()
        {
            if (report != null) return report;
            Phase = TalkPhase.Finished;
            int count = 0, responses = 0; double latency = 0;
            foreach (var turn in Turns) { if (turn.role == "user") count++; else if (turn.latencyMs > 0) { responses++; latency += turn.latencyMs; } }
            report = new SessionReport { id = id, location = Location, npc = Npc, difficulty = Level.ToString(),
                startedAt = started.ToString("o"), endedAt = DateTime.UtcNow.ToString("o"),
                durationSeconds = (DateTime.UtcNow - started).TotalSeconds, userTurns = count,
                success = Success, turns = Turns.ToArray(), practicedExpressions = new List<string>(Practiced).ToArray(),
                averageLatencyMs = responses == 0 ? 0 : latency / responses,
                feedback = (Success ? "Goal completed. " : "Session ended before the goal was completed. Next time: " + Prompt() + " ") +
                    (Location == "Street" ? "Practice giving clear, friendly directions." :
                     Location == "Taxi" ? "Practice telling the driver your destination with 'To ..., please.'" : Practiced.Count > 0 ? "You used useful polite expressions. Try another scenario or reduce your hints." : "Try 'I'd like ...' or 'Could I have ...' to make a polite request.") };
            return report;
        }
        private static Hint Make(string words, string sentence, string meaning) { return new Hint { words = words.Split(','), sentence = sentence, meaning = meaning }; }
        private static bool Has(string value, string pattern) { return Regex.IsMatch(value, "\\b(?:" + pattern + ")\\b"); }
        private static string Match(string value, string pattern) { var m = Regex.Match(value, "\\b(?:" + pattern + ")\\b"); return m.Success ? m.Value : ""; }
        private static string Limit(string text) { return string.IsNullOrEmpty(text) ? "" : text.Substring(0, Math.Min(1000, text.Length)); }
    }
}
