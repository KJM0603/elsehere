import { GameCanvas } from './game/GameCanvas';
import { InteractionPrompt } from './ui/InteractionPrompt';
import { SceneFade } from './ui/SceneFade';

export default function App() {
  return (
    <div className="app">
      <GameCanvas />
      <div className="hud">
        <InteractionPrompt />
      </div>
      <SceneFade />
    </div>
  );
}
