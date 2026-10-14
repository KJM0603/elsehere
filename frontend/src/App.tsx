import { DialoguePanel } from './conversation/DialoguePanel';
import { GameCanvas } from './game/GameCanvas';
import { FeedbackHistory } from './learning/FeedbackHistory';
import { FeedbackPanel } from './learning/FeedbackPanel';
import { ReviewQuiz } from './learning/ReviewQuiz';
import { VocabularyCard } from './learning/VocabularyCard';
import { VocabularyNotebook } from './learning/VocabularyNotebook';
import { AmbientGreeting } from './npc/AmbientGreeting';
import { QuestPanel } from './quests/QuestPanel';
import { QuestTracker } from './quests/QuestTracker';
import { ControlsHint } from './ui/ControlsHint';
import { Crosshair } from './ui/Crosshair';
import { HudMenu } from './ui/HudMenu';
import { InteractionPrompt } from './ui/InteractionPrompt';
import { SceneFade } from './ui/SceneFade';
import { DemoUsageControls } from './usage/DemoUsageControls';
import { TaxiRideHud } from './vehicles/TaxiRideHud';
import { QuotaNotice } from './usage/QuotaNotice';

export default function App() {
  return (
    <div className="app">
      <GameCanvas />
      <div className="hud">
        <HudMenu />
        <QuestPanel />
        <QuestTracker />
        <VocabularyNotebook />
        <ReviewQuiz />
        <FeedbackHistory />
        <VocabularyCard />
        <InteractionPrompt />
        <AmbientGreeting />
        <DialoguePanel />
        <FeedbackPanel />
        <TaxiRideHud />
        <QuotaNotice />
        <DemoUsageControls />
        <ControlsHint />
        <Crosshair />
      </div>
      <SceneFade />
    </div>
  );
}
