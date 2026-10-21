using System;
using System.Runtime.InteropServices;
using UnityEngine;

namespace A305.WebBridge
{
    /// <summary>
    /// Unity와 페이지 JavaScript(window.A305Bridge) 사이의 통로.
    /// 보낼 때는 jslib의 A305_SendToBrowser, 받을 때는 브라우저가
    /// SendMessage(GameObjectName, "OnBrowserMessage", json)으로 부른다.
    /// </summary>
    public class BrowserBridge : MonoBehaviour
    {
        public const string GameObjectName = "WebBridge";

#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")]
        private static extern void A305_SendToBrowser(string json);
#endif

        public event Action<BrowserMessage> MessageReceived;

        public static bool IsAvailable => Application.platform == RuntimePlatform.WebGLPlayer;

        public void Send(BrowserCommand command)
        {
            string json = JsonUtility.ToJson(command);
#if UNITY_WEBGL && !UNITY_EDITOR
            A305_SendToBrowser(json);
#else
            Debug.Log($"[WebBridge] 브라우저가 없어 보내지 않음: {json}");
#endif
        }

        // 브라우저가 SendMessage로 부르는 진입점이라 이름을 바꾸면 poc-bridge.js도 함께 바꾼다.
        public void OnBrowserMessage(string json)
        {
            BrowserMessage message = JsonUtility.FromJson<BrowserMessage>(json);
            MessageReceived?.Invoke(message);
        }
    }
}
