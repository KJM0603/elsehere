import type { AnswerQuality, LocationId, NpcId, VocabEntry } from '../game/types';

/** Phaser 장면과 DOM UI가 서로를 직접 참조하지 않고 주고받는 이벤트입니다. */
export interface GameEventMap {
  /** 플레이어가 NPC에게 말을 걸었습니다. (world → dialogue) */
  'npc:interact': { npcId: NpcId };
  'dialogue:opened': { npcId: NpcId };
  'dialogue:closed': { npcId: NpcId };
  /** 플레이어가 선택하거나 입력한 답이 판정되었습니다. */
  'answer:evaluated': { npcId: NpcId; quality: AnswerQuality };
  /** 장면이 바뀌어 현재 위치가 달라졌습니다. (world → hud) */
  'location:changed': { location: LocationId };
  /** 짧은 안내 메시지를 띄웁니다. */
  'ui:toast': { message: string };
  /** 진행 상황(목표, 단어장, 방문 기록)이 바뀌었습니다. progress 스토어만 발생시킵니다. */
  'progress:changed': Record<string, never>;
  /** 목표가 새로 완료되었습니다. progress 스토어만 발생시킵니다. */
  'objective:completed': { objectiveId: string };
  /** 단어장에 새 표현이 추가되었습니다. progress 스토어만 발생시킵니다. */
  'vocab:learned': { entry: VocabEntry };
  /** 설정이 바뀌었습니다. settings 스토어만 발생시킵니다. */
  'settings:changed': Record<string, never>;
}

type Handler<T> = (payload: T) => void;

class EventBus<Events extends object> {
  private handlers = new Map<keyof Events, Set<Handler<never>>>();

  on<K extends keyof Events>(event: K, handler: Handler<Events[K]>): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler as Handler<never>);
    return () => this.off(event, handler);
  }

  off<K extends keyof Events>(event: K, handler: Handler<Events[K]>): void {
    this.handlers.get(event)?.delete(handler as Handler<never>);
  }

  emit<K extends keyof Events>(event: K, payload: Events[K]): void {
    // 핸들러 안에서 구독을 해제해도 안전하도록 복사본을 순회합니다.
    for (const handler of [...(this.handlers.get(event) ?? [])]) {
      (handler as Handler<Events[K]>)(payload);
    }
  }
}

export const gameEvents = new EventBus<GameEventMap>();
