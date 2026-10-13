import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { clampFrameDelta } from '../game/frameDelta';
import { MODELS } from '../world/modelCatalog';
import { headingOf, LANE_Z } from './traffic';
import { stepTrafficCar, TRAFFIC_CARS, type TrafficCar } from './trafficCars';

export function TrafficCarModel({ car }: { car: TrafficCar }) {
  const spec = MODELS[car.model];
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
    const state = stepTrafficCar(car.id, clampFrameDelta(delta));
    const group = groupRef.current;
    if (state && group) {
      group.position.set(state.x, 0, LANE_Z[state.lane]);
      group.rotation.y = headingOf(state.lane);
    }
  });

  return (
    <group ref={groupRef}>
      <primitive object={instance} scale={spec.scale} />
    </group>
  );
}

/** 거리 도로를 오가는 차들 */
export function StreetTraffic() {
  return (
    <>
      {TRAFFIC_CARS.map((car) => (
        <TrafficCarModel key={car.id} car={car} />
      ))}
    </>
  );
}
