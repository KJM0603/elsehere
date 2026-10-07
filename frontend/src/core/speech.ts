import { settings } from '../state/settings';

/** 브라우저 내장 음성 합성(Web Speech API)으로 영어 문장을 읽어 줍니다. 지원하지 않는 환경에서는 아무 동작도 하지 않습니다. */
const PREFERRED_VOICE_NAMES = ['Google US English', 'Samantha', 'Microsoft Aria', 'Microsoft Jenny', 'Microsoft Zira'];

let cachedVoice: SpeechSynthesisVoice | null = null;

function synth(): SpeechSynthesis | null {
  return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
}

function pickVoice(): SpeechSynthesisVoice | null {
  const engine = synth();
  if (!engine) return null;
  if (cachedVoice) return cachedVoice;
  const voices = engine.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith('en'));
  cachedVoice =
    PREFERRED_VOICE_NAMES.map((name) => voices.find((voice) => voice.name.includes(name))).find(Boolean) ??
    voices.find((voice) => voice.lang.toLowerCase() === 'en-us') ??
    voices[0] ??
    null;
  return cachedVoice;
}

// 목소리 목록은 비동기로 채워지므로 바뀔 때마다 다시 고릅니다.
synth()?.addEventListener?.('voiceschanged', () => {
  cachedVoice = null;
});

export const speech = {
  isSupported(): boolean {
    return synth() !== null;
  },

  speak(text: string): void {
    const engine = synth();
    if (!engine || !text.trim()) return;
    engine.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = settings.get().speechRate;
    const voice = pickVoice();
    if (voice) utterance.voice = voice;
    engine.speak(utterance);
  },

  stop(): void {
    synth()?.cancel();
  },
};
