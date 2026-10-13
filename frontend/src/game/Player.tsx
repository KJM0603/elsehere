import { useKeyboardControls } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import type { Group } from 'three';
import { CharacterModel, type CharacterAnimation } from '../characters/CharacterModel';
import type { BoxCollider } from '../world/placement';
import { resolveCollisions, type Bounds } from './collision';
import type { ControlName } from './controls';
import { useGameStore } from './gameStore';
import { playerPose } from './playerPose';

const WALK_SPEED = 4.5;
const RUN_SPEED = 8;
const PLAYER_RADIUS = 0.45;
const TURN_SMOOTHING = 12;
const CAMERA_TURN_SPEED = 1.8;
/** 계단·받침을 오를 때 높이를 따라가는 속도 */
const STEP_SMOOTHING = 14;

function shortestAngleBetween(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

interface PlayerProps {
  colliders: readonly BoxCollider[];
  bounds: Bounds;
  groundHeightAt: (x: number, z: number) => number;
}

export function Player({ colliders, bounds, groundHeightAt }: PlayerProps) {
  const groupRef = useRef<Group>(null);
  const [animation, setAnimation] = useState<CharacterAnimation>('idle');
  const [, getKeys] = useKeyboardControls<ControlName>();
  // 1인칭 대화 중에는 카메라가 플레이어 머리 위치에 있으므로 몸을 숨긴다.
  const isFirstPerson = useGameStore((state) => state.phase === 'DIALOGUE_FIRST_PERSON');

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) {
      return;
    }
    const { phase, cameraYaw, rotateCamera } = useGameStore.getState();
    const keys = getKeys();
    const canMove = phase === 'EXPLORE_THIRD_PERSON';

    if (canMove && keys.rotateCameraLeft) rotateCamera(CAMERA_TURN_SPEED * delta);
    if (canMove && keys.rotateCameraRight) rotateCamera(-CAMERA_TURN_SPEED * delta);

    // 카메라가 바라보는 방향을 기준으로 앞/옆 입력을 월드 방향으로 바꾼다.
    const inputForward = canMove ? Number(keys.forward) - Number(keys.backward) : 0;
    const inputRight = canMove ? Number(keys.right) - Number(keys.left) : 0;
    const isMoving = inputForward !== 0 || inputRight !== 0;

    if (isMoving) {
      const forwardX = -Math.sin(cameraYaw);
      const forwardZ = -Math.cos(cameraYaw);
      const rightX = Math.cos(cameraYaw);
      const rightZ = -Math.sin(cameraYaw);
      let moveX = forwardX * inputForward + rightX * inputRight;
      let moveZ = forwardZ * inputForward + rightZ * inputRight;
      const length = Math.hypot(moveX, moveZ);
      moveX /= length;
      moveZ /= length;

      const speed = keys.run ? RUN_SPEED : WALK_SPEED;
      const next = resolveCollisions(
        playerPose.x + moveX * speed * delta,
        playerPose.z + moveZ * speed * delta,
        PLAYER_RADIUS,
        colliders,
        bounds,
      );
      playerPose.x = next.x;
      playerPose.z = next.z;

      const targetFacing = Math.atan2(moveX, moveZ);
      const turn = shortestAngleBetween(playerPose.facing, targetFacing);
      playerPose.facing += turn * Math.min(1, TURN_SMOOTHING * delta);
    }

    const groundHeight = groundHeightAt(playerPose.x, playerPose.z);
    playerPose.y += (groundHeight - playerPose.y) * Math.min(1, STEP_SMOOTHING * delta);

    group.position.set(playerPose.x, playerPose.y, playerPose.z);
    group.rotation.y = playerPose.facing;

    const nextAnimation: CharacterAnimation = !isMoving ? 'idle' : keys.run ? 'run' : 'walk';
    if (nextAnimation !== animation) {
      setAnimation(nextAnimation);
    }
  });

  return (
    <group ref={groupRef} visible={!isFirstPerson}>
      <CharacterModel model="student" animation={animation} />
    </group>
  );
}
