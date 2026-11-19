using System.Collections.Generic;
using UnityEngine;

namespace A305.Weather
{
    /// <summary>
    /// 날씨 효과가 내리지 않는 지붕 아래 상자 영역. 다른 씬으로 옮기지 않고 같은 씬 안에 둔 건물 실내(마을 매장·경찰서)에 둔다.
    /// <see cref="WeatherPresenter"/>는 효과가 따라가는 대상이 이 안에 들어오면 효과를 거둔다.
    /// 충돌체 없이 크기만 가져 사물 가리키기 같은 물리 판정에 끼어들지 않는다.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class WeatherShelter : MonoBehaviour
    {
        private static readonly List<WeatherShelter> Enabled = new List<WeatherShelter>();

        [SerializeField]
        [Tooltip("이 객체 기준 상자 가운데")]
        private Vector3 center;

        [SerializeField]
        [Tooltip("이 객체 기준 상자 크기(m)")]
        private Vector3 size = Vector3.one;

        /// <summary>켜져 있는 지붕 아래 영역 중 하나라도 point를 덮는지</summary>
        public static bool Covers(Vector3 point)
        {
            foreach (WeatherShelter shelter in Enabled)
            {
                if (shelter.Contains(point))
                    return true;
            }
            return false;
        }

        public bool Contains(Vector3 point)
        {
            Vector3 offset = transform.InverseTransformPoint(point) - center;
            Vector3 half = size * .5f;
            return Mathf.Abs(offset.x) <= half.x
                && Mathf.Abs(offset.y) <= half.y
                && Mathf.Abs(offset.z) <= half.z;
        }

        private void OnEnable()
        {
            Enabled.Add(this);
        }

        private void OnDisable()
        {
            Enabled.Remove(this);
        }

        private void OnDrawGizmosSelected()
        {
            Gizmos.matrix = transform.localToWorldMatrix;
            Gizmos.color = new Color(.3f, .6f, 1f, .6f);
            Gizmos.DrawWireCube(center, size);
        }
    }
}
