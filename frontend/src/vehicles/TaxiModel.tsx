import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { clampFrameDelta } from '../game/frameDelta';
import { MODELS } from '../world/modelCatalog';
import { TAXI_LANE_Z } from './taxi';
import { currentTaxi, stepTaxi } from './taxiRide';

/** 정류장에 서 있다가 손님을 태우면 다른 정류장으로 달리는 택시 */
export function TaxiModel() {
  const spec = MODELS.taxi;
  const { scene } = useGLTF(spec.url);
  const groupRef = useRef<Group>(null);
  const instance = useMemo(() => {
    const copy = scene.clone();
    copy.traverse((object) => {
      object.castShadow = true;
    });
    return copy;
  }, [scene]);

  useFrame((_, delta) => {
    stepTaxi(clampFrameDelta(delta));
    const group = groupRef.current;
    if (group) {
      const taxi = currentTaxi();
      group.position.set(taxi.x, 0, TAXI_LANE_Z);
      group.rotation.y = taxi.facing;
    }
  });

  return (
    <group ref={groupRef}>
      <primitive object={instance} scale={spec.scale} />
    </group>
  );
}
