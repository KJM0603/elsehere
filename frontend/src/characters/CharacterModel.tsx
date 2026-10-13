import { useAnimations, useGLTF } from '@react-three/drei';
import { useEffect, useMemo, useRef } from 'react';
import { Mesh, MeshStandardMaterial, type Group } from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

export type CharacterAnimation = 'idle' | 'walk' | 'run';

const ANIMATION_CLIPS: Record<CharacterAnimation, string> = {
  idle: 'anim_iddle',
  walk: 'anim_walk',
  run: 'anim_run',
};

const CHARACTER_MODELS = {
  student: '/models/characters/student.glb',
  merchant: '/models/characters/merchant.glb',
} as const;

export type CharacterModelName = keyof typeof CHARACTER_MODELS;

interface CharacterModelProps {
  model: CharacterModelName;
  animation: CharacterAnimation;
  /** 같은 모델로 다른 인물을 표현할 때 숨길 부품 이름(예: 'bag', 'hat') */
  hiddenParts?: readonly string[];
  /** 부품 이름별 덧칠 색상 */
  partColors?: Readonly<Record<string, string>>;
  scale?: number;
}

export function CharacterModel({
  model,
  animation,
  hiddenParts = [],
  partColors = {},
  scale = 0.8,
}: CharacterModelProps) {
  const { scene, animations } = useGLTF(CHARACTER_MODELS[model]);
  const groupRef = useRef<Group>(null);

  const character = useMemo(() => {
    const copy = cloneSkinned(scene);
    copy.traverse((object) => {
      if (!(object instanceof Mesh)) {
        return;
      }
      object.castShadow = true;
      object.visible = !hiddenParts.includes(object.name);
      // 제작자 권장: PBR 금속성 표현을 끄고 거칠기를 1로 두어야 색이 바래지 않는다.
      const material = (object.material as MeshStandardMaterial).clone();
      material.metalness = 0;
      material.roughness = 1;
      const tint = partColors[object.name];
      if (tint) {
        material.color.set(tint);
      }
      object.material = material;
    });
    return copy;
    // 부품 설정은 인물마다 고정값이라 모델이 바뀔 때만 다시 만든다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene]);

  const { actions } = useAnimations(animations, groupRef);

  useEffect(() => {
    const action = actions[ANIMATION_CLIPS[animation]];
    action?.reset().fadeIn(0.2).play();
    return () => {
      action?.fadeOut(0.2);
    };
  }, [actions, animation]);

  return (
    <group ref={groupRef} scale={scale}>
      <primitive object={character} />
    </group>
  );
}
