import type { KeyboardControlsEntry } from '@react-three/drei';

export type ControlName =
  'forward' | 'backward' | 'left' | 'right' | 'run' | 'rotateCameraLeft' | 'rotateCameraRight';

export const KEYBOARD_MAP: KeyboardControlsEntry<ControlName>[] = [
  { name: 'forward', keys: ['KeyW', 'ArrowUp'] },
  { name: 'backward', keys: ['KeyS', 'ArrowDown'] },
  { name: 'left', keys: ['KeyA', 'ArrowLeft'] },
  { name: 'right', keys: ['KeyD', 'ArrowRight'] },
  { name: 'run', keys: ['ShiftLeft', 'ShiftRight'] },
  { name: 'rotateCameraLeft', keys: ['KeyQ'] },
  { name: 'rotateCameraRight', keys: ['KeyE'] },
];
