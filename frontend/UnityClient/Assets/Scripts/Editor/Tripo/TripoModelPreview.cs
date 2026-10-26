using System;
using UnityEditor;
using UnityEngine;

namespace A305.EditorTools.Tripo
{
    public sealed class TripoModelPreview : IDisposable
    {
        private readonly PreviewRenderUtility preview;
        private Vector2 orbit = new Vector2(160f, -10f);
        private float zoom = 1f;
        public GameObject Model { get; }

        public TripoModelPreview(GameObject model)
        {
            Model = model;
            preview = new PreviewRenderUtility();
            preview.AddSingleGO(model);
            preview.camera.fieldOfView = 30f;
            preview.camera.clearFlags = CameraClearFlags.Color;
            preview.camera.backgroundColor = new Color(0.16f, 0.18f, 0.2f);
            preview.lights[0].intensity = 1.2f;
            preview.lights[0].transform.rotation = Quaternion.Euler(35f, 30f, 0f);
            preview.lights[1].intensity = 0.6f;
            preview.lights[1].transform.rotation = Quaternion.Euler(340f, 220f, 0f);
            foreach (var animator in model.GetComponentsInChildren<Animator>(true))
                animator.enabled = false;
            foreach (var skin in model.GetComponentsInChildren<SkinnedMeshRenderer>(true))
                skin.updateWhenOffscreen = true;
        }

        public void SetView(int view)
        {
            float[] angles = { 180f, 90f, 270f, 0f };
            orbit = new Vector2(angles[Mathf.Clamp(view, 0, 3)], 0f);
        }

        public void Draw(Rect rect)
        {
            Event current = Event.current;
            if (rect.Contains(current.mousePosition))
            {
                if (current.type == EventType.MouseDrag)
                {
                    orbit += current.delta;
                    current.Use();
                    GUI.changed = true;
                }
                if (current.type == EventType.ScrollWheel)
                {
                    zoom = Mathf.Clamp(zoom + current.delta.y * 0.05f, 0.2f, 3f);
                    current.Use();
                    GUI.changed = true;
                }
            }
            if (current.type != EventType.Repaint)
                return;
            var renderers = Model.GetComponentsInChildren<Renderer>(true);
            if (renderers.Length == 0)
                return;
            Bounds bounds = renderers[0].bounds;
            foreach (var renderer in renderers)
                bounds.Encapsulate(renderer.bounds);
            float radius = Mathf.Max(bounds.extents.magnitude, 0.01f);
            Quaternion rotation = Quaternion.Euler(-orbit.y, -orbit.x, 0f);
            preview.camera.transform.position =
                bounds.center + rotation * Vector3.back * radius * 4f * zoom;
            preview.camera.transform.LookAt(bounds.center);
            preview.camera.nearClipPlane = radius * 0.01f;
            preview.camera.farClipPlane = radius * 30f;
            preview.BeginPreview(rect, GUIStyle.none);
            preview.Render(true);
            GUI.DrawTexture(rect, preview.EndPreview(), ScaleMode.StretchToFill, false);
        }

        public void Dispose()
        {
            preview.Cleanup();
        }
    }
}
