import type { Object3D } from 'three';
import type { VocabularyId } from './vocabulary';

export interface FocusTargetInfo {
  vocabularyId: VocabularyId;
  x: number;
  z: number;
}

/** 화면 중앙 조준(마우스 잠금 상태)으로 찾을 학습 대상 오브젝트 목록 */
const focusTargets = new Map<Object3D, FocusTargetInfo>();

export function registerFocusTarget(object: Object3D, info: FocusTargetInfo) {
  focusTargets.set(object, info);
}

export function unregisterFocusTarget(object: Object3D) {
  focusTargets.delete(object);
}

export function focusTargetObjects(): Object3D[] {
  return [...focusTargets.keys()];
}

/** 광선에 맞은 메시에서 위로 올라가며 등록된 학습 대상을 찾는다. */
export function findFocusTarget(hitObject: Object3D): FocusTargetInfo | undefined {
  let current: Object3D | null = hitObject;
  while (current) {
    const info = focusTargets.get(current);
    if (info) {
      return info;
    }
    current = current.parent;
  }
  return undefined;
}
