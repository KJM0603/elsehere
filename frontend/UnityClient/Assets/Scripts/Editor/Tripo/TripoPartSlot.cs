using System;
using UnityEngine;

namespace A305.EditorTools.Tripo
{
    [Serializable]
    public sealed class TripoPartSlot
    {
        public string name = "Accessory";
        public string bonePath;
        public GameObject model;
        public TripoAssetKind category = TripoAssetKind.Accessory;
        public TripoAttachmentKind attachment = TripoAttachmentKind.Rigid;
        public Vector3 position;
        public Vector3 rotation;
        public float scale = 1f;
    }

    public static class TripoParts
    {
        public static GameObject Attach(GameObject character, TripoPartSlot slot)
        {
            if (character == null || slot == null || slot.model == null)
                throw new InvalidOperationException("캐릭터와 부품 모델이 필요합니다.");
            if (float.IsNaN(slot.scale) || float.IsInfinity(slot.scale) || slot.scale <= 0f)
                throw new InvalidOperationException(
                    "부품 크기는 양수여야 합니다. 좌우 반전은 별도 모델과 회전으로 조절하세요."
                );
            if (slot.attachment != TripoAttachmentKind.Rigid)
                throw new InvalidOperationException(
                    "이 연결은 강체 소켓만 지원합니다. 스킨 또는 얼굴 표면 추종 연결을 먼저 검증하세요."
                );
            Transform parent = string.IsNullOrEmpty(slot.bonePath)
                ? character.transform
                : character.transform.Find(slot.bonePath);
            if (parent == null)
                throw new InvalidOperationException("소켓 본을 찾을 수 없습니다: " + slot.bonePath);
            GameObject instance = UnityEngine.Object.Instantiate(slot.model, parent, false);
            instance.name = slot.name;
            instance.transform.localPosition = slot.position;
            instance.transform.localRotation = Quaternion.Euler(slot.rotation);
            instance.transform.localScale = Vector3.one * slot.scale;
            return instance;
        }
    }
}
