import { CafeBuilding } from './CafeBuilding';
import { PlacedModel } from './PlacedModel';
import { SignBoard } from './SignBoard';
import { CAFE_FRONT, CROSS_STREET, STREET_PLACEMENTS } from './streetLayout';

const CAFE_SIGN_LINES = ['CAFE', 'Coffee & Bakery'];

const GRASS_COLOR = '#a8d68a';
const SIDEWALK_COLOR = '#d9d4cc';
const PLAZA_COLOR = '#e8dcc4';

const SIDEWALK_WIDTH = CROSS_STREET.sidewalk;
const CROSS_WEST = CROSS_STREET.x - CROSS_STREET.halfWidth;
const CROSS_EAST = CROSS_STREET.x + CROSS_STREET.halfWidth;

function GroundPatch({
  minX,
  maxX,
  minZ,
  maxZ,
  color,
  height = 0,
}: {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  color: string;
  height?: number;
}) {
  return (
    <mesh
      position={[(minX + maxX) / 2, height, (minZ + maxZ) / 2]}
      rotation-x={-Math.PI / 2}
      receiveShadow
    >
      <planeGeometry args={[maxX - minX, maxZ - minZ]} />
      <meshStandardMaterial color={color} />
    </mesh>
  );
}

/** 도로를 덮지 않도록 교차로에서 끊긴 인도 */
function Sidewalks() {
  const mainStreetSides = [-5 - SIDEWALK_WIDTH, 5];
  const crossStreetSides = [CROSS_WEST - SIDEWALK_WIDTH, CROSS_EAST];
  return (
    <>
      {mainStreetSides.flatMap((minZ) => [
        <GroundPatch
          key={`main-west-${minZ}`}
          minX={-90}
          maxX={CROSS_WEST}
          minZ={minZ}
          maxZ={minZ + SIDEWALK_WIDTH}
          color={SIDEWALK_COLOR}
          height={0.01}
        />,
        <GroundPatch
          key={`main-east-${minZ}`}
          minX={CROSS_EAST}
          maxX={90}
          minZ={minZ}
          maxZ={minZ + SIDEWALK_WIDTH}
          color={SIDEWALK_COLOR}
          height={0.01}
        />,
      ])}
      {crossStreetSides.flatMap((minX) => [
        <GroundPatch
          key={`cross-north-${minX}`}
          minX={minX}
          maxX={minX + SIDEWALK_WIDTH}
          minZ={-75}
          maxZ={-5 - SIDEWALK_WIDTH}
          color={SIDEWALK_COLOR}
          height={0.01}
        />,
        <GroundPatch
          key={`cross-south-${minX}`}
          minX={minX}
          maxX={minX + SIDEWALK_WIDTH}
          minZ={5 + SIDEWALK_WIDTH}
          maxZ={45}
          color={SIDEWALK_COLOR}
          height={0.01}
        />,
      ])}
    </>
  );
}

export function StreetScene() {
  return (
    <group>
      <GroundPatch minX={-100} maxX={100} minZ={-80} maxZ={55} color={GRASS_COLOR} height={-0.02} />
      <Sidewalks />
      <GroundPatch minX={-15} maxX={15} minZ={9} maxZ={33} color={PLAZA_COLOR} height={0.005} />
      {STREET_PLACEMENTS.map((placement, index) => (
        <PlacedModel key={`${placement.model}-${index}`} placement={placement} />
      ))}
      <CafeBuilding />
      <SignBoard
        lines={CAFE_SIGN_LINES}
        width={4}
        height={1.4}
        position={[CAFE_FRONT.x - 1, CAFE_FRONT.floorHeight + 5.6, CAFE_FRONT.z + 0.3]}
      />
    </group>
  );
}
