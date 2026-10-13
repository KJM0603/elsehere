import { PlacedModel } from './PlacedModel';
import { SignBoard } from './SignBoard';
import { CAFE_FRONT, STREET_PLACEMENTS } from './streetLayout';

const CAFE_SIGN_LINES = ['CAFE', 'Coffee & Bakery'];

const GRASS_COLOR = '#a8d68a';
const SIDEWALK_COLOR = '#d9d4cc';
const PLAZA_COLOR = '#e8dcc4';

function GroundPatch({
  centerX,
  centerZ,
  width,
  depth,
  color,
  height = 0,
}: {
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
  color: string;
  height?: number;
}) {
  return (
    <mesh position={[centerX, height, centerZ]} rotation-x={-Math.PI / 2} receiveShadow>
      <planeGeometry args={[width, depth]} />
      <meshStandardMaterial color={color} />
    </mesh>
  );
}

export function StreetScene() {
  return (
    <group>
      <GroundPatch
        centerX={0}
        centerZ={10}
        width={200}
        depth={90}
        color={GRASS_COLOR}
        height={-0.02}
      />
      <GroundPatch
        centerX={0}
        centerZ={-7}
        width={180}
        depth={4}
        color={SIDEWALK_COLOR}
        height={0.01}
      />
      <GroundPatch
        centerX={0}
        centerZ={7}
        width={180}
        depth={4}
        color={SIDEWALK_COLOR}
        height={0.01}
      />
      <GroundPatch
        centerX={0}
        centerZ={21}
        width={30}
        depth={24}
        color={PLAZA_COLOR}
        height={0.005}
      />
      {STREET_PLACEMENTS.map((placement, index) => (
        <PlacedModel key={`${placement.model}-${index}`} placement={placement} />
      ))}
      <SignBoard
        lines={CAFE_SIGN_LINES}
        width={4}
        height={1.4}
        position={[CAFE_FRONT.x, CAFE_FRONT.floorHeight + 5.2, CAFE_FRONT.z + 0.05]}
      />
    </group>
  );
}
