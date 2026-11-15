using NUnit.Framework.Interfaces;
using UnityEngine;
using UnityEngine.TestRunner;

[assembly: TestRunCallback(typeof(A305.World.PlayModeTests.PlayModeProgress))]

namespace A305.World.PlayModeTests
{
    // 전체 검사가 오래 걸릴 때 결과 XML이 저장되기 전에도 마지막 실행 항목을 확인한다.
    public sealed class PlayModeProgress : ITestRunCallback
    {
        public void RunStarted(ITest testsToRun) { }

        public void RunFinished(ITestResult result) { }

        public void TestStarted(ITest test)
        {
            if (Application.isBatchMode && !test.IsSuite)
                Debug.Log("검사 시작: " + test.FullName);
        }

        public void TestFinished(ITestResult result)
        {
            if (Application.isBatchMode && !result.Test.IsSuite)
                Debug.Log($"검사 종료: {result.Test.FullName} = {result.ResultState}");
        }
    }
}
