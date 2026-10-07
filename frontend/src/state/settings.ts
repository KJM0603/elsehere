import { gameEvents } from '../core/events';
import { loadJson, saveJson } from './storage';

export interface Settings {
  /** 대사와 선택지의 한국어 번역을 보여줍니다. */
  showKorean: boolean;
  /** NPC 대사를 자동으로 읽어 줍니다. (Web Speech API) */
  autoSpeak: boolean;
  /** 읽기 속도입니다. 0.6 ~ 1.2 */
  speechRate: number;
}

const STORAGE_KEY = 'english-town:settings';
const DEFAULT_SETTINGS: Settings = { showKorean: true, autoSpeak: true, speechRate: 0.9 };

let current: Settings = loadJson(STORAGE_KEY, DEFAULT_SETTINGS);

export const settings = {
  get(): Readonly<Settings> {
    return current;
  },
  update(patch: Partial<Settings>): void {
    current = { ...current, ...patch };
    saveJson(STORAGE_KEY, current);
    gameEvents.emit('settings:changed', {});
  },
};
