import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import type { Group } from 'three';
import { CharacterModel, type CharacterAnimation } from '../characters/CharacterModel';
import { clampFrameDelta } from '../game/frameDelta';
import { useGameStore } from '../game/gameStore';
import { playerPose } from '../game/playerPose';
import { isQuestTarget, useQuestStore } from '../quests/questStore';
import { useAmbientGreetingStore } from './ambientGreetingStore';
import { NPC_PROFILES, NPC_SCALE, type NpcId } from './npcProfiles';
import { SCENES } from '../world/scenes';
import { npcPoses } from './npcPoses';
import { PATROL_ROUTES } from './patrol';
import { pedestrianStates, setPedestrianMode, stepPedestrian } from './pedestrian';

const SPEECH_MARK_HEIGHT = 2.3;

export function Npc({ npcId }: { npcId: NpcId }) {
  const profile = NPC_PROFILES[npcId];
  const groupRef = useRef<Group>(null);
  const [animation, setAnimation] = useState<CharacterAnimation>('idle');
  const isGreeting = useAmbientGreetingStore((state) => state.greetingNpcId === npcId);
  const hasQuest = useQuestStore((state) => isQuestTarget(state.board, npcId));

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) {
      return;
    }
    const { phase, activeNpcId } = useGameStore.getState();
    const isInDialogue = phase !== 'EXPLORE' && activeNpcId === npcId;
    const isGreetingPlayer = useAmbientGreetingStore.getState().greetingNpcId === npcId;
    const route = PATROL_ROUTES[npcId];
    const pedestrian = pedestrianStates[npcId];
    const pose = npcPoses[npcId];
    const scene = SCENES[profile.sceneId];

    let isWalking = false;
    if (isGreetingPlayer) {
      // 먼저 말을 건 행인은 걸음을 멈추고 플레이어를 바라본다.
      pose.facing = Math.atan2(playerPose.x - pose.x, playerPose.z - pose.z);
    } else if (route && pedestrian && !isInDialogue) {
      // 말을 걸었거나(대답·무시) 대화를 마쳐 쉬는 동안에는 다가가던 행인이 인도로 돌아간다.
      const { cooldownUntil, dismissGreeting } = useAmbientGreetingStore.getState();
      if (pedestrian.mode === 'APPROACH' && Date.now() < cooldownUntil) {
        setPedestrianMode(pedestrian, 'RETURN');
      }
      const step = stepPedestrian(
        pedestrian,
        pose,
        route,
        playerPose,
        scene,
        clampFrameDelta(delta),
      );
      if (step.gaveUp) {
        dismissGreeting(); // 바로 다시 다가오지 않도록 쉬게 한다.
      }
      isWalking = step.isWalking;
    }

    // 건물 받침처럼 높은 바닥에 올라서면 그 높이에 선다.
    group.position.set(pose.x, scene.groundHeightAt(pose.x, pose.z) + profile.floorHeight, pose.z);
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
      {(isGreeting || hasQuest) && (
        <Html position={[0, SPEECH_MARK_HEIGHT, 0]} center>
          {/* 수락한 퀘스트가 찾아가라고 가리키는 NPC에는 느낌표를 띄운다. */}
          <div className="speech-mark" aria-hidden="true">
            {isGreeting ? '💬' : '❗'}
          </div>
        </Html>
      )}
    </group>
  );
}
