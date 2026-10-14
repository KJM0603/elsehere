import { DoubleSide } from 'three';
import { CharacterModel } from '../characters/CharacterModel';
import { NPC_PROFILES, NPC_SCALE } from '../npc/npcProfiles';
import { npcPoses } from '../npc/npcPoses';
import { CAFE_PLACEMENTS } from './cafeLayout';
import { PlacedModel } from './PlacedModel';
import type { Placement } from './placement';
import { CAFE_BUILDING, CAFE_FRONT, CAFE_INTERIOR_ORIGIN } from './streetLayout';

/*
 * 거리의 카페 건물. 실내 배치(cafeLayout)를 건물 안에 그대로 놓고 앞면을 유리창 벽으로 세워,
 * 거리에서 창 너머로 들어가게 될 실제 실내와 직원 Emma가 보이게 한다. 들어가면 같은 배치의
 * 카페 장면으로 바뀐다. 실내 사본은 보기만 하므로 호버 학습 대상에서 뺀다.
 * 아래 치수는 실내 기준점에서 잰 값(m)이다. 실내는 x -6~6, z -5~5, 벽 높이 4m다.
 */

const WALL_HEIGHT = 4;
const BUILDING_HEIGHT = 8;
const SHELL = 0.3;

const FACADE_COLOR = '#c98f6e';
const ROOF_COLOR = '#7b5b4c';
const CEILING_COLOR = '#f3e6d0';
const BASE_COLOR = '#bdb7ad';
const AWNING_COLOR = '#c94f45';

// 앞면 유리창 벽. 출입문은 실내 x 1에 있어 거리의 CAFE_FRONT와 맞는다.
const FACADE: Placement[] = [
  { model: 'cafeWindowWall', x: -5, z: 5 },
  { model: 'cafeWindowWall', x: -3, z: 5 },
  { model: 'cafeWindowWall', x: -1, z: 5 },
  { model: 'cafeDoorway', x: 1, z: 5 },
  { model: 'cafeWindowWall', x: 3, z: 5 },
  { model: 'cafeWindowWall', x: 5, z: 5 },
];

const INTERIOR_VIEW: Placement[] = CAFE_PLACEMENTS.map((placement) => ({
  ...placement,
  vocabularyId: undefined,
}));

function Box({
  center,
  size,
  color,
}: {
  center: [number, number, number];
  size: [number, number, number];
  color: string;
}) {
  return (
    <mesh position={center} castShadow receiveShadow>
      <boxGeometry args={size} />
      {/* 창 안쪽에서 보이는 면도 그려 실내 너머로 하늘이 비치지 않게 한다. */}
      <meshStandardMaterial color={color} side={DoubleSide} />
    </mesh>
  );
}

/** 카운터 뒤에 서 있는 Emma. 거리에서는 보기만 하고 들어가야 말을 걸 수 있다. */
function EmmaThroughWindow() {
  const profile = NPC_PROFILES.emma;
  const pose = npcPoses.emma;
  return (
    <group position={[pose.x, profile.floorHeight, pose.z]} rotation-y={pose.facing}>
      <CharacterModel
        model={profile.model}
        animation="idle"
        hiddenParts={profile.hiddenParts}
        partColors={profile.partColors}
        scale={NPC_SCALE}
      />
    </group>
  );
}

export function CafeBuilding() {
  const width = CAFE_BUILDING.maxX - CAFE_BUILDING.minX;
  const baseDepth = CAFE_FRONT.z + 1 - CAFE_BUILDING.minZ;
  const outerHalfWidth = 6 + SHELL;

  return (
    <group>
      {/* 이웃 건물 받침과 같은 높이의 받침. 앞쪽으로 1m 나와 문 앞까지 올라설 수 있다. */}
      <Box
        center={[
          (CAFE_BUILDING.minX + CAFE_BUILDING.maxX) / 2,
          CAFE_INTERIOR_ORIGIN.y / 2,
          CAFE_BUILDING.minZ + baseDepth / 2,
        ]}
        size={[width, CAFE_INTERIOR_ORIGIN.y, baseDepth]}
        color={BASE_COLOR}
      />
      <group position={[CAFE_INTERIOR_ORIGIN.x, CAFE_INTERIOR_ORIGIN.y, CAFE_INTERIOR_ORIGIN.z]}>
        {INTERIOR_VIEW.map((placement, index) => (
          <PlacedModel key={`${placement.model}-${index}`} placement={placement} />
        ))}
        {FACADE.map((placement, index) => (
          <PlacedModel key={`facade-${index}`} placement={placement} />
        ))}
        <EmmaThroughWindow />
        {/* 실내 천장과 외벽 */}
        <Box center={[0, WALL_HEIGHT, 0]} size={[12, 0.05, 10]} color={CEILING_COLOR} />
        <Box
          center={[-6 - SHELL / 2, BUILDING_HEIGHT / 2, -SHELL / 2]}
          size={[SHELL, BUILDING_HEIGHT, 10 + SHELL]}
          color={FACADE_COLOR}
        />
        <Box
          center={[6 + SHELL / 2, BUILDING_HEIGHT / 2, -SHELL / 2]}
          size={[SHELL, BUILDING_HEIGHT, 10 + SHELL]}
          color={FACADE_COLOR}
        />
        <Box
          center={[0, BUILDING_HEIGHT / 2, -5 - SHELL / 2]}
          size={[outerHalfWidth * 2, BUILDING_HEIGHT, SHELL]}
          color={FACADE_COLOR}
        />
        {/* 유리창 벽 위쪽 앞면. 간판이 여기에 붙는다. */}
        <Box
          center={[0, (WALL_HEIGHT + BUILDING_HEIGHT) / 2, 5]}
          size={[outerHalfWidth * 2, BUILDING_HEIGHT - WALL_HEIGHT, 0.5]}
          color={FACADE_COLOR}
        />
        <Box
          center={[0, BUILDING_HEIGHT + 0.2, 0]}
          size={[outerHalfWidth * 2 + 0.4, 0.4, 10 + SHELL + 1]}
          color={ROOF_COLOR}
        />
        {/* 창 위 차양 */}
        <Box center={[0, WALL_HEIGHT - 0.15, 5.9]} size={[12, 0.12, 1.3]} color={AWNING_COLOR} />
      </group>
    </group>
  );
}
