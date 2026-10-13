/**
 * 매 프레임 바뀌는 플레이어 위치. React 렌더링을 일으키지 않도록 상태 저장소 대신
 * 변경 가능한 객체로 두고, 카메라와 근접 판정이 useFrame 안에서 읽는다.
 */
export const playerPose = {
  x: 0,
  z: 0,
  /** 서 있는 바닥 높이(건물 받침 위 등) */
  y: 0,
  /** 캐릭터가 바라보는 방향(라디안, +z를 0으로 둔다) */
  facing: Math.PI,
};

export function placePlayer(x: number, z: number, facing: number) {
  playerPose.x = x;
  playerPose.z = z;
  playerPose.facing = facing;
}

export function distanceFromPlayer(x: number, z: number): number {
  return Math.hypot(playerPose.x - x, playerPose.z - z);
}
