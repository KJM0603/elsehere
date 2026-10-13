import { useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import { Vector3 } from 'three';
import { NPC_PROFILES } from '../npc/npcProfiles';
import { npcPoses } from '../npc/npcPoses';
import { useGameStore } from './gameStore';
import { playerPose } from './playerPose';

const FOLLOW_DISTANCE = 9;
const FOLLOW_HEIGHT = 5.5;
const LOOK_HEIGHT = 1.6;
const FOLLOW_SMOOTHING = 6;
/** 1인칭 대화 시 플레이어 눈높이(m) */
const EYE_HEIGHT = 1.45;
/** 대화창이 화면 아래를 덮으므로 얼굴보다 조금 아래를 조준해 얼굴이 화면 위쪽에 오게 한다. */
const FACE_FRAMING_OFFSET = 0.45;

/**
 * 탐험 중에는 플레이어 뒤에서 따라가는 3인칭, NPC와 대화 중에는
 * 플레이어 눈높이에서 NPC 얼굴을 보는 1인칭으로 카메라를 옮긴다(REQ-04).
 */
export function CameraRig() {
  const camera = useThree((state) => state.camera);
  const desiredPosition = useRef(new Vector3());
  const desiredLook = useRef(new Vector3());
  const currentLook = useRef(new Vector3(0, LOOK_HEIGHT, 0));

  useFrame((_, delta) => {
    const { phase, activeNpcId, cameraYaw } = useGameStore.getState();
    const isFirstPerson = phase === 'DIALOGUE_FIRST_PERSON' && activeNpcId !== null;

    if (isFirstPerson) {
      const npc = npcPoses[activeNpcId];
      desiredPosition.current.set(playerPose.x, playerPose.y + EYE_HEIGHT, playerPose.z);
      desiredLook.current.set(
        npc.x,
        NPC_PROFILES[activeNpcId].faceHeight - FACE_FRAMING_OFFSET,
        npc.z,
      );
    } else {
      desiredPosition.current.set(
        playerPose.x + Math.sin(cameraYaw) * FOLLOW_DISTANCE,
        playerPose.y + FOLLOW_HEIGHT,
        playerPose.z + Math.cos(cameraYaw) * FOLLOW_DISTANCE,
      );
      desiredLook.current.set(playerPose.x, playerPose.y + LOOK_HEIGHT, playerPose.z);
    }

    const smoothing = Math.min(1, FOLLOW_SMOOTHING * delta);
    camera.position.lerp(desiredPosition.current, smoothing);
    currentLook.current.lerp(desiredLook.current, smoothing);
    camera.lookAt(currentLook.current);
  });

  return null;
}
