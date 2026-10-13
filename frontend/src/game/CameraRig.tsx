import { useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import { Vector3 } from 'three';
import { NPC_PROFILES } from '../npc/npcProfiles';
import { npcPoses } from '../npc/npcPoses';
import { useGameStore } from './gameStore';
import { playerPose } from './playerPose';

const FOLLOW_DISTANCE = 10;
/** 3인칭 카메라가 바라보는 지점. 머리 위를 조준해 화면 중앙 조준선이 앞쪽 사물을 가리키게 한다. */
const LOOK_HEIGHT = 2.2;
const FOLLOW_SMOOTHING = 10;
/** 1인칭 시점의 플레이어 눈높이(m) */
const EYE_HEIGHT = 1.45;
/** 1인칭 탐험에서 시선 방향을 잡을 앞쪽 거리(m) */
const FIRST_PERSON_LOOK_DISTANCE = 10;
/** 대화창이 화면 아래를 덮으므로 얼굴보다 조금 아래를 조준해 얼굴이 화면 위쪽에 오게 한다. */
const FACE_FRAMING_OFFSET = 0.45;

/**
 * 탐험 중에는 마우스로 돌리는 3인칭 또는 1인칭 카메라(V키로 전환),
 * NPC와 대화 중에는 플레이어 눈높이에서 NPC 얼굴을 보는 1인칭으로 카메라를 옮긴다(REQ-04).
 */
export function CameraRig() {
  const camera = useThree((state) => state.camera);
  const desiredPosition = useRef(new Vector3());
  const desiredLook = useRef(new Vector3());
  const currentLook = useRef(new Vector3(0, LOOK_HEIGHT, 0));

  useFrame((_, delta) => {
    const { phase, activeNpcId, cameraYaw, cameraPitch, viewMode } = useGameStore.getState();
    const isTalking = phase === 'DIALOGUE_FIRST_PERSON' && activeNpcId !== null;
    const isFirstPersonExplore = !isTalking && viewMode === 'FIRST_PERSON';

    if (isFirstPersonExplore) {
      // 1인칭 둘러보기는 마우스를 바로 따라가야 하므로 시선은 보간하지 않는다.
      const eyeY = playerPose.y + EYE_HEIGHT;
      camera.position.set(playerPose.x, eyeY, playerPose.z);
      currentLook.current.set(
        playerPose.x - Math.sin(cameraYaw) * Math.cos(cameraPitch) * FIRST_PERSON_LOOK_DISTANCE,
        eyeY - Math.sin(cameraPitch) * FIRST_PERSON_LOOK_DISTANCE,
        playerPose.z - Math.cos(cameraYaw) * Math.cos(cameraPitch) * FIRST_PERSON_LOOK_DISTANCE,
      );
      camera.lookAt(currentLook.current);
      return;
    }

    if (isTalking) {
      const npc = npcPoses[activeNpcId];
      desiredPosition.current.set(playerPose.x, playerPose.y + EYE_HEIGHT, playerPose.z);
      desiredLook.current.set(
        npc.x,
        NPC_PROFILES[activeNpcId].faceHeight - FACE_FRAMING_OFFSET,
        npc.z,
      );
    } else {
      const horizontalDistance = Math.cos(cameraPitch) * FOLLOW_DISTANCE;
      desiredLook.current.set(playerPose.x, playerPose.y + LOOK_HEIGHT, playerPose.z);
      desiredPosition.current.set(
        playerPose.x + Math.sin(cameraYaw) * horizontalDistance,
        desiredLook.current.y + Math.sin(cameraPitch) * FOLLOW_DISTANCE,
        playerPose.z + Math.cos(cameraYaw) * horizontalDistance,
      );
    }

    const smoothing = Math.min(1, FOLLOW_SMOOTHING * delta);
    camera.position.lerp(desiredPosition.current, smoothing);
    currentLook.current.lerp(desiredLook.current, smoothing);
    camera.lookAt(currentLook.current);
  });

  return null;
}
