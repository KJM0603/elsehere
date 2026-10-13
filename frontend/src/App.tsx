import { DialoguePanel } from './conversation/DialoguePanel';
import { GameCanvas } from './game/GameCanvas';
import { FeedbackPanel } from './learning/FeedbackPanel';
import { ReviewQuiz } from './learning/ReviewQuiz';
import { VocabularyCard } from './learning/VocabularyCard';
import { VocabularyNotebook } from './learning/VocabularyNotebook';
import { AmbientGreeting } from './npc/AmbientGreeting';
import { HudMenu } from './ui/HudMenu';
import { InteractionPrompt } from './ui/InteractionPrompt';
import { SceneFade } from './ui/SceneFade';

export default function App() {
  return (
    <div className="app">
      <GameCanvas />
      <div className="hud">
        <HudMenu />
        <VocabularyNotebook />
        <ReviewQuiz />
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
