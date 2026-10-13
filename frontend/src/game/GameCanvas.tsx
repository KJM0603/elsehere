import { KeyboardControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Suspense } from 'react';
import { CrosshairFocus } from '../learning/CrosshairFocus';
import { FocusRangeWatcher } from '../learning/FocusRangeWatcher';
import { AmbientTriggerWatcher } from '../npc/AmbientTriggerWatcher';
import { Npc } from '../npc/Npc';
import type { NpcId } from '../npc/npcProfiles';
import { TaxiModel } from '../vehicles/TaxiModel';
import { StreetTraffic } from '../vehicles/TrafficCarModel';
import { CafeScene } from '../world/CafeScene';
import { SCENES, type SceneId } from '../world/scenes';
import { STREET_SPAWN } from '../world/streetLayout';
import { StreetScene } from '../world/StreetScene';
import { CameraRig } from './CameraRig';
import { KEYBOARD_MAP } from './controls';
import { useGameStore } from './gameStore';
import { InteractionDetector } from './InteractionDetector';
import { Player } from './Player';
import { PointerLockController } from './PointerLockController';
import { placePlayer } from './playerPose';

const SKY_COLOR = '#bfe3f2';
const NPCS_BY_SCENE: Record<SceneId, NpcId[]> = { street: ['alex'], cafe: ['emma'] };

placePlayer(STREET_SPAWN.x, STREET_SPAWN.z, Math.PI);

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
  const sceneId = useGameStore((state) => state.sceneId);
  const scene = SCENES[sceneId];

  return (
    <KeyboardControls map={KEYBOARD_MAP}>
      <Canvas shadows camera={{ position: [0, 6, 25], fov: 50 }}>
        <color attach="background" args={[SKY_COLOR]} />
        <fog attach="fog" args={[SKY_COLOR, 60, 140]} />
        <Lights />
        <Suspense fallback={null}>
          {sceneId === 'street' ? <StreetScene /> : <CafeScene />}
          {NPCS_BY_SCENE[sceneId].map((npcId) => (
            <Npc key={npcId} npcId={npcId} />
          ))}
          <Player
            colliders={scene.colliders}
            bounds={scene.bounds}
            groundHeightAt={scene.groundHeightAt}
            movingColliders={scene.movingColliders}
          />
          {sceneId === 'street' && (
            <>
              <StreetTraffic />
              <TaxiModel />
            </>
          )}
        </Suspense>
        <CameraRig />
        <InteractionDetector />
        <FocusRangeWatcher />
        <AmbientTriggerWatcher />
        <PointerLockController />
        <CrosshairFocus />
      </Canvas>
    </KeyboardControls>
  );
}
