using System;
using System.Collections;
using System.Runtime.InteropServices;
using System.Text;
using UnityEngine;
using UnityEngine.Networking;

namespace LanguageTown
{
    [Serializable] public class BrowserCommand { public string action, value; }
    [Serializable] public class ViewState
    {
        public string screen, location, npc, phase, partial, stage, summary, difficulty, nearby, notice, provider, inputMode;
        public Hint hint;
        public Turn[] turns;
        public SessionReport report;
        public ReportArchive archive;
        public bool firstPerson, useApi, streetInvitationsEnabled;
        public string invitationNpc, invitationReason;
        public int speechId;
    }
    [Serializable] public class CoachRequest
    {
        public string location, difficulty, stage, summary, partial, fallback;
        public Turn[] turns;
    }
    [Serializable] public class CoachResponse { public string text, provider, error; public Hint hint; }

    public sealed class PrototypeApp : MonoBehaviour
    {
        private readonly Conversation conversation = new Conversation();
        private readonly TownWorld world = new TownWorld();
        private ReportStore store;
        private string screen = "explore", inputMode = "voice", notice = "", provider = "규칙 기반 NPC 대화", editorText = "", lastJson = "";
        private Difficulty difficulty = Difficulty.Beginner;
        private bool useApi, browserFocused;
        private float nextPublish;
        private int generation, hintGeneration, speechId, utteranceId;
        private Hint hint;
        private SessionReport selectedReport;
        private string apiBase;

        #if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] private static extern void TownPublish(string json);
        #else
        private static void TownPublish(string json) { }
        #endif

        private void Start()
        {
            Application.targetFrameRate = 60; gameObject.name = "Prototype";
            #if UNITY_WEBGL && !UNITY_EDITOR
            WebGLInput.captureAllKeyboardInput = false;
            #else
            inputMode = "mock"; // The Editor debug UI has no browser microphone bridge.
            #endif
            apiBase = Application.absoluteURL.StartsWith("http") ? new Uri(new Uri(Application.absoluteURL), "/api/").ToString() : "http://127.0.0.1:8765/api/";
            store = new ReportStore(); notice = store.Error; world.Create(); Publish();
        }
        private void Update()
        {
            world.Tick(screen == "explore" && !browserFocused);
            if (screen == "explore" && world.TryStartStreetEncounter(!browserFocused)) { screen = "invite"; notice = ""; }
            if (!browserFocused)
            {
                if (screen == "explore" && Input.GetKeyDown(KeyCode.E)) Interact();
                if (screen == "talk" && Input.GetKeyDown(KeyCode.Space) && inputMode == "mock") ToggleMock();
                if (Input.GetKeyDown(KeyCode.Escape))
                { if (screen == "talk") EndSession(); else if (screen == "invite") DeclineInvitation(); else screen = "explore"; }
            }
            if (Time.unscaledTime >= nextPublish) { nextPublish = Time.unscaledTime + .1f; Publish(); }
        }
        public void OnBrowserCommand(string json)
        {
            BrowserCommand command;
            try { command = JsonUtility.FromJson<BrowserCommand>(json); } catch { return; }
            if (command == null) return;
            switch (command.action)
            {
                case "focus": browserFocused = command.value == "true"; break;
                case "travel": if (screen == "explore") world.Travel(command.value); break;
                case "talk": if (screen == "explore") Interact(); break;
                case "difficulty": if (screen == "explore" && Enum.TryParse(command.value, out Difficulty level)) difficulty = level; break;
                case "api": if (screen == "explore") useApi = command.value == "true"; break;
                case "invitations": if (screen == "explore") world.SetStreetInvitationsEnabled(command.value == "true"); break;
                case "invite-accept": if (screen == "invite") BeginConversation("Street"); break;
                case "invite-decline": if (screen == "invite") DeclineInvitation(); break;
                case "mode": if (conversation.Phase != TalkPhase.Listening && conversation.Phase != TalkPhase.Processing) inputMode = command.value; break;
                case "mock": if (screen == "talk") ToggleMock(); break;
                case "listen": if (screen == "talk") { if (conversation.StartListening()) utteranceId++; else notice = "Wait for your turn."; } break;
                case "partial": if (screen == "talk" && conversation.Phase == TalkPhase.Listening) { conversation.SetPartial(command.value); RefreshHint(); } break;
                case "cancel": conversation.CancelListening(); utteranceId++; hintGeneration++; notice = command.value ?? ""; break;
                case "submit": if (screen == "talk") Submit(command.value, inputMode); break;
                case "text": if (screen == "talk" && conversation.StartListening()) Submit(command.value, "text"); break;
                case "npc-done": if (command.value == speechId.ToString()) NpcFinished(); break;
                case "end": if (screen == "talk") EndSession(); break;
                case "reports": if (screen == "explore") { screen = "reports"; selectedReport = null; } break;
                case "report": if (screen == "reports") selectedReport = store.Archive.reports.Find(r => r.id == command.value); break;
                case "close": if (screen == "reports") { screen = "explore"; selectedReport = null; } break;
            }
            Publish();
        }
        private void Interact()
        {
            if (world.Nearby == "Home") { screen = "reports"; selectedReport = null; return; }
            if (world.Nearby == "") { notice = "Walk into a place, or use the travel buttons."; return; }
            BeginConversation(world.Nearby);
        }
        private void BeginConversation(string location)
        {
            conversation.Begin(location, difficulty); screen = "talk"; generation++; notice = "";
            world.ConversationView(true, location == "Street"); hint = conversation.Recommend(); NewSpeech();
        }
        private void DeclineInvitation()
        {
            world.EndStreetEncounter(300f);
            screen = "explore";
        }
        private void NewSpeech() { speechId++; StartCoroutine(SpeechFallback(speechId)); }
        private IEnumerator SpeechFallback(int token)
        {
            #if UNITY_WEBGL && !UNITY_EDITOR
            yield return new WaitForSecondsRealtime(20);
            #else
            yield return new WaitForSecondsRealtime(1.5f);
            #endif
            if (token == speechId && screen == "talk") NpcFinished();
        }
        private void NpcFinished()
        {
            conversation.NpcFinished();
            if (conversation.Success && screen == "talk") EndSession();
        }
        private void ToggleMock()
        {
            if (conversation.Phase == TalkPhase.Listening) { Submit(conversation.Partial, "mock"); return; }
            if (!conversation.StartListening()) return;
            StartCoroutine(MockPartial(Sample(), ++utteranceId));
        }
        private string Sample()
        {
            if (conversation.Location == "Street") return "The cafe is across the square on your left.";
            if (conversation.Stage == "confirm") return "Yes, that's correct. Thank you.";
            if (conversation.Stage == "payment") return conversation.Location == "Airport" ? "My gate is B12." : "By card, please.";
            if (conversation.Location == "Cafe") return conversation.Item == "" ? "I'd like a hot latte for here, please." : conversation.Option == "" ? "Hot, please." : "For here, please.";
            if (conversation.Location == "Restaurant") return "I'd like vegetarian pasta and water, please.";
            return "I'm flying to London with one bag. A window seat, please.";
        }
        private IEnumerator MockPartial(string sample, int token)
        {
            string partial = "";
            foreach (string word in sample.Split(' '))
            {
                yield return new WaitForSecondsRealtime(.28f);
                if (token != utteranceId || conversation.Phase != TalkPhase.Listening) yield break;
                partial = (partial + " " + word).Trim(); conversation.SetPartial(partial); RefreshHint();
            }
        }
        private void Submit(string text, string source)
        {
            if (!conversation.Submit(text, source)) return;
            utteranceId++; hintGeneration++; notice = ""; StartCoroutine(Respond(text, generation));
        }
        private IEnumerator Respond(string text, int token)
        {
            double start = Time.realtimeSinceStartupAsDouble;
            string reply = conversation.Advance(text), source = "local";
            if (useApi)
            {
                using (var request = Request("dialogue", reply))
                {
                    yield return request.SendWebRequest();
                    if (generation != token || screen != "talk") yield break;
                    var response = Parse(request);
                    if (response != null && !string.IsNullOrWhiteSpace(response.text)) { reply = response.text; source = response.provider ?? "local"; }
                    if (response == null || !string.IsNullOrEmpty(response.error)) notice = "AI service unavailable. Continuing with local practice.";
                }
            }
            if (generation != token || screen != "talk") yield break;
            provider = source == "llm" ? "연결된 AI 대화" : "규칙 기반 NPC 대화";
            conversation.Speak(reply, source, (Time.realtimeSinceStartupAsDouble - start) * 1000);
            hint = conversation.Recommend(); NewSpeech(); Publish();
        }
        private void RefreshHint()
        {
            hint = conversation.Recommend(); int token = ++hintGeneration;
            if (useApi && difficulty != Difficulty.Immersion) StartCoroutine(RemoteHint(token));
        }
        private IEnumerator RemoteHint(int token)
        {
            yield return new WaitForSecondsRealtime(.65f);
            if (token != hintGeneration || conversation.Phase != TalkPhase.Listening) yield break;
            using (var request = Request("recommend", ""))
            {
                yield return request.SendWebRequest();
                if (token != hintGeneration || conversation.Phase != TalkPhase.Listening) yield break;
                var response = Parse(request);
                if (response?.hint == null || response.provider != "llm" || response.hint.words == null) yield break;
                hint = response.hint;
                if (difficulty != Difficulty.Beginner) hint.meaning = "";
                if (difficulty == Difficulty.Advanced) { hint.sentence = ""; if (hint.words.Length > 1) hint.words = new[] { hint.words[0] }; }
            }
        }
        private UnityWebRequest Request(string route, string fallback)
        {
            var body = new CoachRequest { location = conversation.Location, difficulty = difficulty.ToString(), stage = conversation.Stage,
                summary = conversation.Summary(), partial = conversation.Partial, fallback = fallback, turns = conversation.Turns.ToArray() };
            var request = new UnityWebRequest(apiBase + route, "POST");
            request.uploadHandler = new UploadHandlerRaw(Encoding.UTF8.GetBytes(JsonUtility.ToJson(body)));
            request.downloadHandler = new DownloadHandlerBuffer(); request.SetRequestHeader("Content-Type", "application/json"); request.timeout = 12;
            return request;
        }
        private static CoachResponse Parse(UnityWebRequest request)
        {
            if (request.result != UnityWebRequest.Result.Success) return null;
            try { return JsonUtility.FromJson<CoachResponse>(request.downloadHandler.text); } catch { return null; }
        }
        private void EndSession()
        {
            generation++; utteranceId++; hintGeneration++; speechId++; selectedReport = conversation.Finish();
            if (!store.Save(selectedReport)) notice = store.Error;
            screen = "reports"; world.ConversationView(false); world.EndStreetEncounter();
        }
        private void Publish()
        {
            if (store == null) return;
            var state = new ViewState { screen = screen, location = conversation.Location ?? "Town Square", npc = conversation.Npc ?? "",
                phase = conversation.Phase.ToString(), partial = conversation.Partial, stage = conversation.Stage, summary = conversation.Summary(),
                difficulty = difficulty.ToString(), nearby = world.Nearby, notice = notice, provider = provider, inputMode = inputMode,
                hint = hint ?? new Hint(), turns = conversation.Turns.ToArray(), report = selectedReport, archive = store.Archive,
                firstPerson = world.FirstPerson, useApi = useApi, speechId = speechId,
                streetInvitationsEnabled = world.StreetInvitationsEnabled,
                invitationNpc = screen == "invite" ? "Alex" : "",
                invitationReason = screen == "invite" ? "Willow Cafe로 가는 길을 찾고 있어요." : "" };
            string json = JsonUtility.ToJson(state); if (json == lastJson) return; lastJson = json; TownPublish(json);
        }
        #if !UNITY_WEBGL || UNITY_EDITOR
        private Vector2 scroll;
        private void OnGUI()
        {
            if (store == null) return;
            GUI.skin.label.wordWrap = true;
            GUILayout.BeginArea(new Rect(18, 18, 390, Screen.height - 36), GUI.skin.box);
            GUILayout.Label("LANGUAGE TOWN  /  " + screen.ToUpperInvariant());
            if (screen == "explore")
            {
                GUILayout.Label("WASD move · hold right mouse to look · V camera · E talk");
                foreach (var place in new[] { "Cafe", "Restaurant", "Airport", "Home" })
                    if (GUILayout.Button("Travel to " + place)) world.Travel(place);
                GUILayout.Label("Nearby: " + world.Nearby);
                if (GUILayout.Button("Interact")) Interact();
                if (GUILayout.Button("Reports")) screen = "reports";
            }
            else if (screen == "invite")
            {
                GUILayout.Label("Alex is looking for Willow Cafe. Accept this conversation request?");
                if (GUILayout.Button("Accept")) BeginConversation("Street");
                if (GUILayout.Button("Decline (5-minute pause)")) DeclineInvitation();
            }
            else if (screen == "talk")
            {
                GUILayout.Label(conversation.Npc + " / " + conversation.Phase);
                if (conversation.Turns.Count > 0) GUILayout.Label(conversation.Turns[conversation.Turns.Count - 1].text);
                GUILayout.Label("Heard: " + conversation.Partial); GUILayout.Label("Hint: " + hint?.sentence);
                if (GUILayout.Button("Space: start / finish Mock speech")) ToggleMock();
                GUI.SetNextControlName("utterance"); editorText = GUILayout.TextField(editorText);
                browserFocused = GUI.GetNameOfFocusedControl() == "utterance";
                if (GUILayout.Button("Send text") && conversation.StartListening()) { Submit(editorText, "text"); editorText = ""; }
                if (GUILayout.Button("End conversation")) EndSession();
            }
            else
            {
                scroll = GUILayout.BeginScrollView(scroll);
                foreach (var report in store.Archive.reports)
                { GUILayout.Label(report.location + " / " + (report.success ? "Completed" : "Practice")); GUILayout.Label(report.feedback); }
                GUILayout.EndScrollView(); if (GUILayout.Button("Back to town")) screen = "explore";
            }
            GUILayout.Label(notice); GUILayout.EndArea();
        }
        #endif
    }
}
