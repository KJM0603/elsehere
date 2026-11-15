using UnityEngine;

namespace A305.World
{
    /// <summary>
    /// 개발 예정 지역의 안내판 하나가 경계선을 따라 보는 사람 곁으로 옮겨 가며 정면을 보인다.
    /// 높이는 보는 자리에서 사이 건물의 지붕선 바로 위로 보이는 가장 낮은 곳에 맞춘다.
    /// 트인 곳에서는 정면 시야의 구름 바로 위에, 건물 앞에서는 지붕 바로 위에 보이게 하려는 것이다.
    /// </summary>
    public sealed class BoundaryFollowingSign : MonoBehaviour
    {
        [SerializeField]
        [Tooltip("안내판이 오가는 경계선의 한쪽 끝(월드 좌표). 높이는 가장 낮을 때의 높이다.")]
        private Vector3 lineStart;

        [SerializeField]
        [Tooltip("안내판이 오가는 경계선의 반대쪽 끝(월드 좌표)")]
        private Vector3 lineEnd;

        [SerializeField]
        [Tooltip("안내판이 올라갈 수 있는 가장 높은 곳")]
        private float maxHeight = 40f;

        [SerializeField]
        [Tooltip("지붕선 위로 띄우는 여유. 안내판 높이의 절반보다 커야 판이 가려지지 않는다.")]
        private float clearance = 3f;

        [SerializeField]
        [Tooltip("높이가 바뀌는 빠르기(m/초). 건물 모서리를 지날 때 튀지 않게 한다.")]
        private float riseSpeed = 30f;

        [SerializeField]
        [Tooltip("경계선을 같은 간격으로 나눈 지점마다, 마을 쪽으로 가로막는 건물의 지붕 높이. 없으면 0.")]
        private float[] roofHeights = new float[0];

        [SerializeField]
        [Tooltip("같은 지점마다, 경계선에서 그 건물의 마을 쪽 벽까지의 수평 거리")]
        private float[] roofDistances = new float[0];

        public void Configure(
            Vector3 start,
            Vector3 end,
            float highest,
            float aboveRoof,
            float[] heights,
            float[] distances
        )
        {
            lineStart = start;
            lineEnd = end;
            maxHeight = highest;
            clearance = aboveRoof;
            roofHeights = heights;
            roofDistances = distances;
        }

        private void LateUpdate()
        {
            Camera viewer = Camera.main;
            if (viewer != null)
                Follow(viewer.transform.position, riseSpeed * Time.unscaledDeltaTime);
        }

        /// <summary>
        /// 경계선 위에서 보는 위치와 가장 가까운 곳으로 옮기고, 지붕선 위로 보이는 높이로 맞춘 뒤 앞면(+Z)을 그쪽으로 돌린다.
        /// </summary>
        public void Follow(Vector3 viewerPosition, float maxRise = float.PositiveInfinity)
        {
            Vector3 line = lineEnd - lineStart;
            line.y = 0;
            float along =
                line.sqrMagnitude < 0.0001f
                    ? 0
                    : Mathf.Clamp01(
                        Vector3.Dot(viewerPosition - lineStart, line) / line.sqrMagnitude
                    );
            Vector3 beside = lineStart + line * along;
            Vector3 gap = viewerPosition - beside;
            gap.y = 0;
            float height = Mathf.MoveTowards(
                transform.position.y,
                VisibleHeight(along, gap.magnitude, viewerPosition.y),
                maxRise
            );
            transform.position = new Vector3(beside.x, height, beside.z);

            // 아래에서 올려다봐도 글자가 눕지 않게 높이 차이까지 맞춰 향한다.
            Vector3 toViewer = viewerPosition - transform.position;
            if (toViewer.sqrMagnitude >= 0.0001f)
                transform.rotation = Quaternion.LookRotation(toViewer);
        }

        // 눈에서 지붕 모서리를 스치는 시선이 경계선에 닿는 높이.
        private float VisibleHeight(float along, float viewerDistance, float eyeHeight)
        {
            float lowest = lineStart.y;
            if (roofHeights.Length == 0)
                return lowest;
            int sample = Mathf.RoundToInt(along * (roofHeights.Length - 1));
            float roof = roofHeights[sample];
            float roofDistance = roofDistances[sample];
            // 가로막는 건물이 없거나, 이미 그 건물과 경계선 사이에 서 있다.
            if (roof <= eyeHeight || viewerDistance <= roofDistance)
                return lowest;
            float overRoof =
                eyeHeight
                + (roof - eyeHeight) * viewerDistance / (viewerDistance - roofDistance)
                + clearance;
            return Mathf.Clamp(overRoof, lowest, maxHeight);
        }
    }
}
