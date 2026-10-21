using System.Collections.Generic;
using UnityEngine;

namespace A305.World
{
    /// <summary>
    /// 카메라와 플레이어 사이를 가리거나 카메라가 파고든 소품(나무 잎, 가로등, 차양, 매단 등)을 잠깐 숨긴다.
    /// 이 소품들은 충돌체가 없어(카메라 벽 검사에 걸리지 않게) 카메라가 그대로 뚫고 들어가기 때문이다.
    /// 소품은 움직이지 않으므로 묶음마다 처음 테두리 상자를 기억해 두고 매 프레임 광선과 비교한다.
    /// </summary>
    public class SeeThroughOccluders : MonoBehaviour
    {
        private const float MarginMeters = 0.15f;
        private const float FocusHeightMeters = 0.7f;

        private Transform viewer;
        private Transform target;
        private Renderer[][] groups;
        private Bounds[] groupBounds;
        private bool[] hidden;

        public void Initialize(Transform cameraTransform, Transform followTarget, List<Renderer[]> occluderGroups)
        {
            viewer = cameraTransform;
            target = followTarget;
            groups = occluderGroups.ToArray();
            groupBounds = new Bounds[groups.Length];
            hidden = new bool[groups.Length];
            for (int i = 0; i < groups.Length; i++)
            {
                Bounds bounds = groups[i][0].bounds;
                foreach (Renderer part in groups[i])
                {
                    bounds.Encapsulate(part.bounds);
                }

                bounds.Expand(MarginMeters * 2f);
                groupBounds[i] = bounds;
            }
        }

        private void LateUpdate()
        {
            if (viewer == null || target == null)
            {
                return;
            }

            Vector3 eye = viewer.position;
            Vector3 toFocus = target.position + Vector3.up * FocusHeightMeters - eye;
            float distance = toFocus.magnitude;
            var ray = new Ray(eye, distance > 0.01f ? toFocus / distance : viewer.forward);
            for (int i = 0; i < groups.Length; i++)
            {
                bool blocks = groupBounds[i].Contains(eye)
                    || (groupBounds[i].IntersectRay(ray, out float hit) && hit < distance);
                if (blocks == hidden[i])
                {
                    continue;
                }

                hidden[i] = blocks;
                foreach (Renderer part in groups[i])
                {
                    part.enabled = !blocks;
                }
            }
        }
    }
}
