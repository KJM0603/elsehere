import { OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Suspense } from 'react';
import { StreetScene } from '../world/StreetScene';

const SKY_COLOR = '#bfe3f2';

function Lights() {
  return (
    <>
      <hemisphereLight args={['#ffffff', '#b9d7a0', 1.2]} />
      <directionalLight
        position={[30, 45, 25]}
        intensity={1.8}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-60}
        shadow-camera-right={60}
        shadow-camera-top={60}
        shadow-camera-bottom={-60}
      />
    </>
  );
}

export function GameCanvas() {
  return (
    <Canvas shadows camera={{ position: [0, 30, 45], fov: 50 }}>
      <color attach="background" args={[SKY_COLOR]} />
      <fog attach="fog" args={[SKY_COLOR, 60, 140]} />
      <Lights />
      <Suspense fallback={null}>
        <StreetScene />
      </Suspense>
      <OrbitControls target={[0, 0, 5]} />
    </Canvas>
  );
}
