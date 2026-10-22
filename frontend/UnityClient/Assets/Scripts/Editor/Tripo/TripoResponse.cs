using System;
using UnityEngine;

namespace A305.EditorTools.Tripo
{
    public static class TripoResponse
    {
        public static T Read<T>(string json)
            where T : class
        {
            var response = new Envelope<T> { code = int.MinValue };
            try
            {
                JsonUtility.FromJsonOverwrite(json, response);
            }
            catch (ArgumentException exception)
            {
                throw new FormatException("Tripo 응답을 해석할 수 없습니다.", exception);
            }
            if (response.code == int.MinValue)
            {
                throw new FormatException("Tripo 응답이 비어 있습니다.");
            }
            if (response.code != 0)
            {
                string guidance =
                    response.code == 2010 ? "크레딧 잔액을 확인하세요."
                    : response.code == 1000 || response.code == 1001 ? "API 키를 확인하세요."
                    : "Tripo 콘솔에서 오류를 확인하세요.";
                throw new TripoRequestRejectedException(response.code, guidance);
            }
            return response.data ?? throw new FormatException("Tripo 응답에 결과가 없습니다.");
        }

        [Serializable]
        private sealed class Envelope<T>
        {
            public int code;
            public T data = default;
        }
    }
}
