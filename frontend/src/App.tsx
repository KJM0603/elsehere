import { DialoguePanel } from './conversation/DialoguePanel';
import { GameCanvas } from './game/GameCanvas';
import { FeedbackPanel } from './learning/FeedbackPanel';
import { VocabularyCard } from './learning/VocabularyCard';
import { AmbientGreeting } from './npc/AmbientGreeting';
import { InteractionPrompt } from './ui/InteractionPrompt';
import { SceneFade } from './ui/SceneFade';

export default function App() {
  return (
    <div className="app">
      <GameCanvas />
      <div className="hud">
        <VocabularyCard />
        <InteractionPrompt />
        <AmbientGreeting />
        <DialoguePanel />
        <FeedbackPanel />
      </div>
      <SceneFade />
    </div>
  );
}
