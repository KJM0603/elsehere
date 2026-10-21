using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using A305.Npc;
using A305.WebBridge;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.InputSystem.UI;
using UnityEngine.Networking;
using UnityEngine.UI;

namespace A305.Poc
{
    /// <summary>
    /// 1주차 WebGL 위험 확인 PoC. 빈 씬에 이 컴포넌트 하나만 두면 카메라·조명·시험 UI를 코드로 만든다.
    /// A: SSE와 음성을 Unity(UnityWebRequest·AudioClip)로, B: 같은 일을 브라우저(fetch·Web Audio)로,
    /// C: 브라우저 녹음 → 16kHz WAV → STT, D: Unity 입력창 한글 IME.
    /// 화면 글은 WebGL에 한글 글꼴이 없어 영어로 쓰고, 같은 결과를 브라우저 쪽 패널에도 보낸다.
    /// </summary>
    public class WebGlPocRunner : MonoBehaviour
    {
        private const string EditorServerOrigin = "http://127.0.0.1:8770";
        private const string ReplyPath = "/v1/npc/reply";
        private const string AudioPath = "/v1/audio/";
        private const string SttPath = "/v1/stt";
        private const int RecordMaxMs = 15000;
        private const int RecordSilenceMs = 3000;
        private const string ReplyRequestJson =
            "{\"npc\":\"emma\",\"text\":\"Can I get a latte?\",\"history\":[],\"tts\":true}";

        // 화면 왼쪽은 시험 UI라 인형은 오른쪽 절반(x > 0)에 세운다.
        private const float DollRowStartX = 0.15f;
        private const float DollSpacingMeters = 0.37f;

        private static readonly Color BackgroundColor = PlaceholderDollLooks.Hex("#F3EEE4");
        private static readonly Color FloorColor = PlaceholderDollLooks.Hex("#E8E1D3");
        private static readonly Color UiTextColor = PlaceholderDollLooks.Hex("#3F423A");

        [SerializeField]
        [Tooltip("URP Lit 무광 재질. 인형·바닥이 복제해 쓴다. PocBuild.CreateScene이 연결한다")]
        private Material matteMaterial;

        private readonly SortedDictionary<string, string> results = new SortedDictionary<string, string>();
        private readonly Dictionary<int, AudioClip> readyClips = new Dictionary<int, AudioClip>();
        private readonly Dictionary<int, double> clipReceivedAt = new Dictionary<int, double>();

        private BrowserBridge bridge;
        private AudioSource npcVoice;
        private Font uiFont;
        private Text resultText;
        private Text imeText;

        private ReplyMeasurement reply;
        private int replyCount;
        private int nextClipSeq;
        private double clipEndsAt;
        private float worstFrameSeconds;
        private string recordKey;
        private double recordStartedAt;

        private static double Now => Time.realtimeSinceStartupAsDouble;

        private void Start()
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            // 비교용 HTML 입력창에도 글을 칠 수 있게 Unity가 키보드를 독차지하지 않는다.
            WebGLInput.captureAllKeyboardInput = false;
#endif
            if (matteMaterial == null)
            {
                Debug.LogError("matteMaterial이 연결되지 않았습니다. PocBuild.CreateScene으로 씬을 다시 만드세요.", this);
                enabled = false;
                return;
            }

            uiFont = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            BuildWorld();
            BuildUi();

            bridge = new GameObject(BrowserBridge.GameObjectName).AddComponent<BrowserBridge>();
            bridge.MessageReceived += OnBrowserMessage;
            bridge.Send(new BrowserCommand { cmd = "ready", text = Application.unityVersion });

            results["0_env"] = $"Unity {Application.unityVersion}, platform {Application.platform}, server {ServerUrl("")}";
            ShowResults();
        }

        private void Update()
        {
            worstFrameSeconds = Mathf.Max(worstFrameSeconds, Time.unscaledDeltaTime);
            PlayNextClipWhenReady();
        }

        // ---- A·B: NPC 대답 스트림 ----

        private void RunUnityStream()
        {
            reply = StartReply("A_unity_stream_audio");
            StartCoroutine(StreamWithUnityWebRequest(reply));
        }

        private void RunBrowserStream()
        {
            reply = StartReply("B_browser_stream_audio");
            bridge.Send(
                new BrowserCommand
                {
                    cmd = "stream",
                    requestId = reply.Id,
                    url = ReplyPath,
                    body = ReplyRequestJson,
                    playAudio = true,
                }
            );
        }

        private ReplyMeasurement StartReply(string key)
        {
            StopAllCoroutines();
            npcVoice.Stop();
            readyClips.Clear();
            clipReceivedAt.Clear();
            nextClipSeq = 0;
            clipEndsAt = 0;
            worstFrameSeconds = 0f;
            replyCount++;
            return new ReplyMeasurement(key, $"reply-{replyCount}", Now);
        }

        private IEnumerator StreamWithUnityWebRequest(ReplyMeasurement measurement)
        {
            var handler = new StreamingDownloadHandler(e => HandleReplyEvent(measurement, e.Name, e.Data, true));

            using (var request = new UnityWebRequest(ServerUrl(ReplyPath), UnityWebRequest.kHttpVerbPOST))
            {
                request.uploadHandler = new UploadHandlerRaw(Encoding.UTF8.GetBytes(ReplyRequestJson));
                request.downloadHandler = handler;
                request.SetRequestHeader("Content-Type", "application/json");

                yield return request.SendWebRequest();

                measurement.TransportChunks = handler.ChunkCount;
                if (request.result != UnityWebRequest.Result.Success)
                {
                    measurement.Error = request.error;
                }
            }

            ShowResults();
        }

        private void HandleReplyEvent(ReplyMeasurement measurement, string eventName, string json, bool playInUnity)
        {
            if (measurement != reply)
            {
                return;
            }

            double elapsedMs = MsSince(measurement.StartedAt);
            NpcReplyEventData data = JsonUtility.FromJson<NpcReplyEventData>(json);

            switch (eventName)
            {
                case "delta":
                    if (measurement.DeltaCount == 0)
                    {
                        measurement.FirstDeltaMs = elapsedMs;
                    }

                    measurement.DeltaCount++;
                    measurement.Subtitle.Append(data.text);
                    break;
                case "audio":
                    measurement.AudioCount++;
                    if (playInUnity)
                    {
                        StartCoroutine(LoadClip(measurement, data, Now));
                    }

                    break;
                case "done":
                    measurement.DoneMs = elapsedMs;
                    break;
                case "error":
                    measurement.Error = data.code;
                    break;
            }

            ShowResults();
        }

        private IEnumerator LoadClip(ReplyMeasurement measurement, NpcReplyEventData audio, double receivedAt)
        {
            if (!audio.tts || string.IsNullOrEmpty(audio.audio_id))
            {
                readyClips[audio.seq] = null;
                yield break;
            }

            using (UnityWebRequest request = UnityWebRequestMultimedia.GetAudioClip(
                       ServerUrl(AudioPath + audio.audio_id),
                       AudioType.WAV
                   ))
            {
                yield return request.SendWebRequest();

                if (request.result != UnityWebRequest.Result.Success)
                {
                    measurement.AudioWaits.Add($"seq{audio.seq}: {request.error}");
                    readyClips[audio.seq] = null;
                    yield break;
                }

                AudioClip clip = DownloadHandlerAudioClip.GetContent(request);

                // WebGL은 브라우저가 디코딩을 끝낼 때까지 Loading 상태다.
                while (clip.loadState == AudioDataLoadState.Loading)
                {
                    yield return null;
                }

                clipReceivedAt[audio.seq] = receivedAt;
                readyClips[audio.seq] = clip;
            }
        }

        private void PlayNextClipWhenReady()
        {
            if (Now < clipEndsAt || !readyClips.TryGetValue(nextClipSeq, out AudioClip clip))
            {
                return;
            }

            readyClips.Remove(nextClipSeq);

            if (clip != null)
            {
                npcVoice.clip = clip;
                npcVoice.Play();
                clipEndsAt = Now + clip.length;
                reply.AudioWaits.Add(
                    $"seq{nextClipSeq}: {MsSince(clipReceivedAt[nextClipSeq]):0}ms "
                        + $"(clip {clip.length:0.00}s, {clip.frequency}Hz, {clip.samples} samples)"
                );
                ShowResults();
            }

            nextClipSeq++;
        }

        // ---- C: 녹음 ----

        private void RunRecord(string source)
        {
            recordKey = $"C_record_{source}";
            recordStartedAt = Now;
            results[recordKey] = "starting...";
            ShowResults();
            bridge.Send(
                new BrowserCommand
                {
                    cmd = "record_start",
                    source = source,
                    url = SttPath,
                    maxMs = RecordMaxMs,
                    silenceMs = RecordSilenceMs,
                }
            );
        }

        private void StopRecord()
        {
            bridge.Send(new BrowserCommand { cmd = "record_stop" });
        }

        // ---- 브라우저 알림 ----

        private void OnBrowserMessage(BrowserMessage message)
        {
            switch (message.type)
            {
                case "sse":
                    if (reply != null && message.requestId == reply.Id)
                    {
                        HandleReplyEvent(reply, message.sseEvent, message.data, false);
                    }

                    break;
                case "stream_end":
                    if (reply != null && message.requestId == reply.Id)
                    {
                        reply.TransportChunks = message.bytes;
                        reply.Error = message.code;
                    }

                    break;
                case "audio_play":
                    reply?.AudioWaits.Add(
                        $"seq{message.seq}: {message.waitMs:0}ms (buffer {message.ms / 1000.0:0.00}s, {message.sampleRate}Hz)"
                    );
                    break;
                case "record_started":
                    results[recordKey] = $"recording (mic ready after {MsSince(recordStartedAt):0}ms)";
                    break;
                case "record_stopped":
                    results[recordKey] = $"stopped by {message.reason} after {message.ms:0}ms, converting...";
                    break;
                case "stt_result":
                    results[recordKey] =
                        $"stop {message.reason}, recorded {message.ms:0}ms -> WAV {message.bytes} bytes, "
                        + $"{message.sampleRate}Hz, {message.audioMs:0}ms after trim, upload+STT {message.uploadMs:0}ms\n"
                        + $"stt: {message.text}";
                    break;
                case "error":
                    results[recordKey ?? "C_record"] = $"error {message.code}: {message.message}";
                    break;
            }

            ShowResults();
        }

        // ---- D: 한글 IME ----

        private void OnImeChanged(string value)
        {
            string codepoints = string.Join(" ", value.Select(c => $"U+{(int)c:X4}"));
            imeText.text = $"length {value.Length}: {codepoints}";
            bridge.Send(new BrowserCommand { cmd = "report", name = "D_unity_ime", text = $"[{value}] {codepoints}" });
        }

        // ---- 결과 표시 ----

        private void ShowResults()
        {
            if (reply != null)
            {
                results[reply.Key] = reply.Describe(worstFrameSeconds);
            }

            resultText.text = string.Join("\n\n", results.Select(pair => $"{pair.Key}\n{pair.Value}"));

            if (bridge == null)
            {
                return;
            }

            foreach (KeyValuePair<string, string> pair in results)
            {
                bridge.Send(new BrowserCommand { cmd = "report", name = pair.Key, text = pair.Value });
            }
        }

        private static double MsSince(double startedAt)
        {
            return (Now - startedAt) * 1000.0;
        }

        private static string ServerUrl(string path)
        {
            string page = Application.absoluteURL;
            if (string.IsNullOrEmpty(page))
            {
                return EditorServerOrigin + path;
            }

            return new Uri(page).GetLeftPart(UriPartial.Authority) + path;
        }

        // ---- 화면 만들기 ----

        private void BuildWorld()
        {
            var cameraObject = new GameObject("Main Camera", typeof(Camera), typeof(AudioListener));
            cameraObject.tag = "MainCamera";
            cameraObject.transform.SetPositionAndRotation(new Vector3(0f, 0.95f, -3.2f), Quaternion.Euler(6f, 0f, 0f));
            var poCamera = cameraObject.GetComponent<Camera>();
            poCamera.fieldOfView = 40f;
            poCamera.clearFlags = CameraClearFlags.SolidColor;
            poCamera.backgroundColor = BackgroundColor;
            npcVoice = cameraObject.AddComponent<AudioSource>();
            npcVoice.playOnAwake = false;

            // 시트처럼 그림자가 옅고 부드럽게: 밝은 단색 환경광 + 약한 그림자
            RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Flat;
            RenderSettings.ambientLight = new Color(0.72f, 0.7f, 0.66f);
            var lightObject = new GameObject("Directional Light", typeof(Light));
            var sun = lightObject.GetComponent<Light>();
            sun.type = LightType.Directional;
            sun.intensity = 0.9f;
            sun.shadows = LightShadows.Soft;
            sun.shadowStrength = 0.35f;
            lightObject.transform.rotation = Quaternion.Euler(40f, -20f, 0f);

            Transform floor = GameObject.CreatePrimitive(PrimitiveType.Plane).transform;
            floor.localScale = new Vector3(2f, 1f, 1f);
            floor.GetComponent<Renderer>().sharedMaterial = PlaceholderDollBuilder.MatteMaterial(FloorColor, matteMaterial);

            PlaceholderDollLook[] looks = PlaceholderDollLooks.All;
            for (int i = 0; i < looks.Length; i++)
            {
                GameObject doll = PlaceholderDollBuilder.Build(looks[i], matteMaterial);
                doll.transform.position = new Vector3(DollRowStartX + i * DollSpacingMeters, 0f, 0f);
                doll.AddComponent<DollIdleSway>();
            }
        }

        private void BuildUi()
        {
            new GameObject("EventSystem", typeof(EventSystem), typeof(InputSystemUIInputModule));

            var canvasObject = new GameObject("PocCanvas", typeof(Canvas), typeof(CanvasScaler), typeof(GraphicRaycaster));
            canvasObject.GetComponent<Canvas>().renderMode = RenderMode.ScreenSpaceOverlay;
            var scaler = canvasObject.GetComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1280f, 720f);
            scaler.matchWidthOrHeight = 0.5f;
            Transform root = canvasObject.transform;

            var resources = new DefaultControls.Resources();
            float y = 16f;
            AddButton(root, resources, "A. Stream + audio in Unity (UnityWebRequest)", ref y, RunUnityStream);
            AddButton(root, resources, "B. Stream + audio in browser (fetch)", ref y, RunBrowserStream);
            AddButton(root, resources, "C1. Record mic -> 16kHz WAV -> STT", ref y, () => RunRecord("mic"));
            AddButton(root, resources, "C2. Record test tone (no mic)", ref y, () => RunRecord("tone"));
            AddButton(root, resources, "C3. Stop recording", ref y, StopRecord);

            y += 8f;
            AddText(root, "D. Type Korean in the Unity field (IME test):", new Vector2(16f, y), new Vector2(420f, 24f));
            y += 28f;

            GameObject fieldObject = DefaultControls.CreateInputField(resources);
            Place(fieldObject, root, new Vector2(16f, y), new Vector2(420f, 40f));
            UseUiFont(fieldObject);
            fieldObject.GetComponent<InputField>().onValueChanged.AddListener(OnImeChanged);
            y += 48f;

            imeText = AddText(root, "length 0", new Vector2(16f, y), new Vector2(420f, 48f));
            y += 52f;

            // 전체 결과는 페이지 오른쪽 패널에도 나오므로 여기는 좁게 둔다.
            resultText = AddText(root, "", new Vector2(16f, y), new Vector2(420f, 704f - y));
            resultText.fontSize = 12;
        }

        private void AddButton(Transform root, DefaultControls.Resources resources, string label, ref float y, Action onClick)
        {
            GameObject buttonObject = DefaultControls.CreateButton(resources);
            Place(buttonObject, root, new Vector2(16f, y), new Vector2(420f, 40f));
            UseUiFont(buttonObject);
            buttonObject.GetComponentInChildren<Text>().text = label;
            buttonObject.GetComponent<Button>().onClick.AddListener(() => onClick());
            y += 46f;
        }

        private Text AddText(Transform root, string content, Vector2 topLeft, Vector2 size)
        {
            var textObject = new GameObject("Text", typeof(RectTransform), typeof(Text));
            Place(textObject, root, topLeft, size);
            var text = textObject.GetComponent<Text>();
            text.font = uiFont;
            text.fontSize = 16;
            text.color = UiTextColor;
            text.text = content;
            return text;
        }

        private void UseUiFont(GameObject uiObject)
        {
            foreach (Text text in uiObject.GetComponentsInChildren<Text>())
            {
                text.font = uiFont;
                text.fontSize = 16;
            }
        }

        private static void Place(GameObject uiObject, Transform parent, Vector2 topLeft, Vector2 size)
        {
            var rect = (RectTransform)uiObject.transform;
            rect.SetParent(parent, false);
            rect.anchorMin = new Vector2(0f, 1f);
            rect.anchorMax = new Vector2(0f, 1f);
            rect.pivot = new Vector2(0f, 1f);
            rect.anchoredPosition = new Vector2(topLeft.x, -topLeft.y);
            rect.sizeDelta = size;
        }

        private class ReplyMeasurement
        {
            public ReplyMeasurement(string key, string id, double startedAt)
            {
                Key = key;
                Id = id;
                StartedAt = startedAt;
            }

            public string Key { get; }
            public string Id { get; }
            public double StartedAt { get; }
            public double FirstDeltaMs { get; set; } = -1;
            public double DoneMs { get; set; } = -1;
            public int DeltaCount { get; set; }
            public int AudioCount { get; set; }
            public int TransportChunks { get; set; } = -1;
            public string Error { get; set; }
            public StringBuilder Subtitle { get; } = new StringBuilder();
            public List<string> AudioWaits { get; } = new List<string>();

            public string Describe(float worstFrameSeconds)
            {
                string error = string.IsNullOrEmpty(Error) ? "" : $", error {Error}";
                return $"first delta {FirstDeltaMs:0}ms, done {DoneMs:0}ms, transport chunks {TransportChunks}, "
                    + $"deltas {DeltaCount}, audio events {AudioCount}{error}\n"
                    + $"audio event -> play start: [{string.Join(", ", AudioWaits)}], worst frame {worstFrameSeconds * 1000f:0}ms\n"
                    + $"subtitle: {Subtitle}";
            }
        }
    }
}
