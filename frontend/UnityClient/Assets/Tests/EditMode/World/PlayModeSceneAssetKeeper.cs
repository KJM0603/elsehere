using System.Collections.Generic;
using System.Linq;
using NUnit.Framework.Interfaces;
using UnityEditor;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestRunner;

[assembly: TestRunCallback(typeof(A305.World.Tests.PlayModeSceneAssetKeeper))]

namespace A305.World.Tests
{
    /// <summary>
    /// PlayMode 테스트 실행 동안 장면을 불러오며 읽은 프로젝트 에셋을 붙잡아 둔다.
    /// 테스트는 장면을 Single 모드로 거듭 불러오는데, 그때마다 Unity가 쓰지 않는 에셋을 비워
    /// 같은 에셋을 디스크에서 다시 읽는다(TownScene 한 번에 4~6초, 붙잡으면 2초 안팎).
    /// 테스트와 게임 코드는 프리팹·머티리얼을 복사본으로 바꿔 쓰므로 함께 붙잡는다.
    /// 데이터 에셋(ScriptableObject)은 값을 직접 바꾸는 코드가 있으면 다음 테스트로 넘어가므로 붙잡지 않는다.
    /// </summary>
    public sealed class PlayModeSceneAssetKeeper : ITestRunCallback
    {
        // 정적 참조가 남은 에셋은 Resources.UnloadUnusedAssets가 비우지 않는다.
        private static readonly HashSet<Object> Kept = new HashSet<Object>();

        public void RunStarted(ITest testsToRun)
        {
            if (!Application.isPlaying)
                return;
            SceneManager.sceneLoaded -= KeepLoadedAssets;
            SceneManager.sceneLoaded += KeepLoadedAssets;
        }

        public void RunFinished(ITestResult testResults)
        {
            SceneManager.sceneLoaded -= KeepLoadedAssets;
            Kept.Clear();
        }

        public void TestStarted(ITest test) { }

        public void TestFinished(ITestResult result) { }

        internal static IEnumerable<Object> Keepable(IEnumerable<Object> loaded) =>
            loaded.Where(asset =>
                EditorUtility.IsPersistent(asset)
                && asset is not ScriptableObject
                && asset is not RenderTexture
            );

        private static void KeepLoadedAssets(Scene scene, LoadSceneMode mode) =>
            Kept.UnionWith(Keepable(Resources.FindObjectsOfTypeAll<Object>()));
    }
}
