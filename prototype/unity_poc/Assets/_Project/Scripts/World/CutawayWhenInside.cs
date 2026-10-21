using System;
using UnityEngine;

namespace A305.World
{
    /// <summary>
    /// 대상(플레이어)이 건물 안에 들어가면 위층·지붕을 숨겨, 3인칭 카메라가 위에서 실내를 내려다볼 수 있게 한다.
    /// 밖에 나오면 다시 보인다. 숨길 때는 충돌체도 함께 꺼서 카메라가 지붕에 걸리지 않는다.
    /// </summary>
    public class CutawayWhenInside : MonoBehaviour
    {
        private Transform target;
        private Func<Vector3, bool> isInside;
        private GameObject[] hiddenWhenInside;
        private bool hidden;

        public void Initialize(Transform followTarget, Func<Vector3, bool> insideTest, GameObject[] parts)
        {
            target = followTarget;
            isInside = insideTest;
            hiddenWhenInside = parts;
        }

        private void LateUpdate()
        {
            if (target == null)
            {
                return;
            }

            bool inside = isInside(target.position);
            if (inside == hidden)
            {
                return;
            }

            hidden = inside;
            foreach (GameObject part in hiddenWhenInside)
            {
                part.SetActive(!hidden);
            }
        }
    }
}
