import { useGLTF } from '@react-three/drei';
import { useMemo } from 'react';
import { MODELS } from './modelCatalog';
import { rotationOf, type Placement } from './placement';

export function PlacedModel({ placement }: { placement: Placement }) {
  const spec = MODELS[placement.model];
  const { scene } = useGLTF(spec.url);
  const instance = useMemo(() => {
    const copy = scene.clone();
    copy.traverse((object) => {
      object.castShadow = true;
      object.receiveShadow = true;
    });
    return copy;
  }, [scene]);

  return (
    <primitive
      object={instance}
      position={[placement.x, placement.y ?? 0, placement.z]}
      rotation-y={rotationOf(placement)}
      scale={spec.scale}
    />
  );
}
