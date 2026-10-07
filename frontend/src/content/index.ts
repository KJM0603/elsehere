import type {
  DialogueScript,
  LocationId,
  Mission,
  NpcDefinition,
  NpcId,
  Objective,
  PlaceDefinition,
  PlaceId,
} from '../game/types';
import { DIALOGUES } from './dialogues';
import { MISSIONS } from './missions';
import { NPCS } from './npcs';
import { PLACES } from './places';
import { TOWN_MAP } from './town';

export { DIALOGUES, MISSIONS, NPCS, PLACES, TOWN_MAP };

export function getPlace(placeId: PlaceId): PlaceDefinition {
  return PLACES[placeId];
}

export function getNpc(npcId: NpcId): NpcDefinition {
  const npc = NPCS.find((item) => item.id === npcId);
  if (!npc) throw new Error(`Unknown NPC: ${npcId}`);
  return npc;
}

export function getNpcsAt(location: LocationId): NpcDefinition[] {
  return NPCS.filter((npc) => npc.location === location);
}

export function getDialogue(dialogueId: string): DialogueScript {
  const script = DIALOGUES[dialogueId];
  if (!script) throw new Error(`Unknown dialogue: ${dialogueId}`);
  return script;
}

export function getMissionAt(location: LocationId): Mission | undefined {
  return MISSIONS.find((mission) => mission.location === location);
}

export function findObjective(objectiveId: string): { mission: Mission; objective: Objective } | undefined {
  for (const mission of MISSIONS) {
    const objective = mission.objectives.find((item) => item.id === objectiveId);
    if (objective) return { mission, objective };
  }
  return undefined;
}
