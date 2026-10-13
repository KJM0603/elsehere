import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import type { Group } from 'three';
import { CharacterModel, type CharacterAnimation } from '../characters/CharacterModel';
import { useGameStore } from '../game/gameStore';
import { NPC_PROFILES, type NpcId } from './npcProfiles';
import { npcPoses } from './npcPoses';
import { advancePatrol, PATROL_ROUTES } from './patrol';

const NPC_SCALE = 0.8;

export function Npc({ npcId }: { npcId: NpcId }) {
  const profile = NPC_PROFILES[npcId];
  const groupRef = useRef<Group>(null);
  const [animation, setAnimation] = useState<CharacterAnimation>('idle');

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) {
      return;
    }
    const { phase, activeNpcId } = useGameStore.getState();
    const isInDialogue = phase !== 'EXPLORE_THIRD_PERSON' && activeNpcId === npcId;
    const route = PATROL_ROUTES[npcId];
    const pose = npcPoses[npcId];

    let isWalking = false;
    if (route && !isInDialogue) {
      advancePatrol(pose, route, delta);
      isWalking = true;
    }

    group.position.set(pose.x, profile.floorHeight, pose.z);
    group.rotation.y = pose.facing;

    const nextAnimation: CharacterAnimation = isWalking ? 'walk' : 'idle';
    if (nextAnimation !== animation) {
      setAnimation(nextAnimation);
    }
  });

  return (
    <group ref={groupRef}>
      <CharacterModel
        model={profile.model}
        animation={animation}
        hiddenParts={profile.hiddenParts}
        partColors={profile.partColors}
        scale={NPC_SCALE}
      />
    </group>
  );
}
