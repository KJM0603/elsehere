import { useKeyboardControls } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import type { Group } from 'three';
import { CharacterModel, type CharacterAnimation } from '../characters/CharacterModel';
import type { BoxCollider } from '../world/placement';
import { resolveCollisions, type Bounds } from './collision';
import type { ControlName } from './controls';
import { clampFrameDelta } from './frameDelta';
import { useGameStore } from './gameStore';
import { playerPose } from './playerPose';

const WALK_SPEED = 4.5;
const RUN_SPEED = 8;
const PLAYER_RADIUS = 0.45;
const TURN_SMOOTHING = 12;
/** 계단·받침을 오를 때 높이를 따라가는 속도 */
const STEP_SMOOTHING = 14;

function shortestAngleBetween(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

interface PlayerProps {
  colliders: readonly BoxCollider[];
  bounds: Bounds;
  groundHeightAt: (x: number, z: number) => number;
  movingColliders: () => BoxCollider[];
}

export function Player({ colliders, bounds, groundHeightAt, movingColliders }: PlayerProps) {
  const groupRef = useRef<Group>(null);
  const [animation, setAnimation] = useState<CharacterAnimation>('idle');
  const [, getKeys] = useKeyboardControls<ControlName>();
  // 1인칭(대화 또는 1인칭 탐험)에서는 카메라가 플레이어 머리 위치에 있으므로, 택시 안에서는 차에 가려지므로 몸을 숨긴다.
  const isFirstPerson = useGameStore(
    (state) =>
      state.phase === 'DIALOGUE_FIRST_PERSON' ||
      state.phase === 'RIDING_TAXI' ||
      state.viewMode === 'FIRST_PERSON',
  );
  const isSitting = useGameStore((state) => state.seatedAt !== null);

  useFrame((_, frameDelta) => {
    const delta = clampFrameDelta(frameDelta);
    const group = groupRef.current;
    if (!group) {
      return;
    }
    const { phase, cameraYaw, seatedAt, standUp } = useGameStore.getState();
    const keys = getKeys();
    const canMove = phase === 'EXPLORE';

    // 카메라가 바라보는 방향을 기준으로 앞/옆 입력을 월드 방향으로 바꾼다.
    const inputForward = canMove ? Number(keys.forward) - Number(keys.backward) : 0;
    const inputRight = canMove ? Number(keys.right) - Number(keys.left) : 0;
    const hasMoveInput = inputForward !== 0 || inputRight !== 0;

    if (seatedAt) {
      // 앉아 있는 동안에는 의자에 머물고, 이동 키를 누르면 일어선다.
      if (hasMoveInput) {
        standUp();
      }
      const seatY = groundHeightAt(seatedAt.x, seatedAt.z) + seatedAt.height;
      group.position.set(playerPose.x, seatY, playerPose.z);
      group.rotation.y = playerPose.facing;
      if (animation !== 'idle') {
        setAnimation('idle');
      }
      return;
    }
    const isMoving = hasMoveInput;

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
        [...colliders, ...movingColliders()],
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
      <CharacterModel model="student" animation={animation} isSitting={isSitting} />
    </group>
  );
}
