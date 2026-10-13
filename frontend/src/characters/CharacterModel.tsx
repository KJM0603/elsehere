import { useAnimations, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Euler, Mesh, MeshStandardMaterial, PropertyBinding, Quaternion, type Group } from 'three';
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

/*
 * 팩에 앉기 애니메이션이 없어, 대기 동작 위에 허벅지를 앞으로 들고 정강이를 아래로 접어
 * 앉은 자세를 만든다. 값은 Rigify DEF 뼈대(뼈 방향이 +Y)를 기준으로 화면을 보며 맞췄다.
 */
const SITTING_THIGH_ANGLE = -Math.PI / 2;
const SITTING_SHIN_ANGLE = Math.PI / 2;

function rotationAroundX(angle: number): Quaternion {
  return new Quaternion().setFromEuler(new Euler(angle, 0, 0));
}

const SITTING_BONE_ROTATIONS: Record<string, Quaternion> = {
  'DEF-thigh.L': rotationAroundX(SITTING_THIGH_ANGLE),
  'DEF-thigh.R': rotationAroundX(SITTING_THIGH_ANGLE),
  'DEF-shin.L': rotationAroundX(SITTING_SHIN_ANGLE),
  'DEF-shin.R': rotationAroundX(SITTING_SHIN_ANGLE),
};

interface CharacterModelProps {
  model: CharacterModelName;
  animation: CharacterAnimation;
  /** 같은 모델로 다른 인물을 표현할 때 숨길 부품 이름(예: 'bag', 'hat') */
  hiddenParts?: readonly string[];
  /** 부품 이름별 덧칠 색상 */
  partColors?: Readonly<Record<string, string>>;
  scale?: number;
  /** 의자·벤치에 앉은 자세로 다리를 접는다. */
  isSitting?: boolean;
}

export function CharacterModel({
  model,
  animation,
  hiddenParts = [],
  partColors = {},
  scale = 0.8,
  isSitting = false,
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

  const sittingBones = useMemo(
    () =>
      Object.entries(SITTING_BONE_ROTATIONS).flatMap(([boneName, rotation]) => {
        // GLTFLoader는 노드 이름의 '.'을 지우므로(DEF-thigh.L → DEF-thighL) 같은 규칙으로 찾는다.
        const bone = character.getObjectByName(PropertyBinding.sanitizeNodeName(boneName));
        return bone ? [{ bone, rotation }] : [];
      }),
    [character],
  );

  // useAnimations가 이번 프레임 동작을 적용한 뒤에 실행되도록 그 아래에서 등록한다.
  useFrame(() => {
    if (!isSitting) {
      return;
    }
    for (const { bone, rotation } of sittingBones) {
      bone.quaternion.multiply(rotation);
    }
  });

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
