import { CAFE_PLACEMENTS } from './cafeLayout';
import { PlacedModel } from './PlacedModel';

const OUTSIDE_COLOR = '#c7b79c';

export function CafeScene() {
  return (
    <group>
      {/* 창밖과 단면 아래가 비어 보이지 않도록 넓은 바닥을 깐다. */}
      <mesh position={[0, -0.55, 0]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[80, 80]} />
        <meshStandardMaterial color={OUTSIDE_COLOR} />
      </mesh>
      {CAFE_PLACEMENTS.map((placement, index) => (
        <PlacedModel key={`${placement.model}-${index}`} placement={placement} />
      ))}
    </group>
  );
}
