import { useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import { Vector3 } from 'three';
import { useGameStore } from './gameStore';
import { playerPose } from './playerPose';

const FOLLOW_DISTANCE = 9;
const FOLLOW_HEIGHT = 5.5;
const LOOK_HEIGHT = 1.6;
const FOLLOW_SMOOTHING = 6;

/** 탐험 중 플레이어 뒤에서 따라가는 3인칭 카메라 */
export function CameraRig() {
  const camera = useThree((state) => state.camera);
  const desiredPosition = useRef(new Vector3());
  const lookTarget = useRef(new Vector3());

  useFrame((_, delta) => {
    const { cameraYaw } = useGameStore.getState();
    desiredPosition.current.set(
      playerPose.x + Math.sin(cameraYaw) * FOLLOW_DISTANCE,
      FOLLOW_HEIGHT,
      playerPose.z + Math.cos(cameraYaw) * FOLLOW_DISTANCE,
    );
    lookTarget.current.set(playerPose.x, LOOK_HEIGHT, playerPose.z);

    camera.position.lerp(desiredPosition.current, Math.min(1, FOLLOW_SMOOTHING * delta));
    camera.lookAt(lookTarget.current);
  });

  return null;
}
