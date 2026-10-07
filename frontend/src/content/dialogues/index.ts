import type { DialogueScript } from '../../game/types';
import { baristaDialogue } from './barista';
import { cafeGuestDialogue } from './cafe_guest';
import { clerkDialogue } from './clerk';
import { doctorDialogue } from './doctor';
import { guideDialogue } from './guide';
import { passerbyDialogue } from './passerby';
import { receptionistDialogue } from './receptionist';
import { waiterDialogue } from './waiter';

// 대화 스크립트 목록입니다. 키는 스크립트 id(= NPC id)와 같습니다.
export const DIALOGUES: Record<string, DialogueScript> = {
  guide: guideDialogue,
  passerby: passerbyDialogue,
  barista: baristaDialogue,
  cafe_guest: cafeGuestDialogue,
  waiter: waiterDialogue,
  receptionist: receptionistDialogue,
  doctor: doctorDialogue,
  clerk: clerkDialogue,
};
