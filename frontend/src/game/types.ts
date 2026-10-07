import type { CHARACTER_IDS, DIRECTIONS, FLOOR_TEXTURES, NPC_IDS, PLACE_IDS } from './constants';

export type PlaceId = (typeof PLACE_IDS)[number];
/** 마을(실외)을 포함한 현재 위치입니다. */
export type LocationId = PlaceId | 'town';
export type NpcId = (typeof NPC_IDS)[number];
export type CharacterId = (typeof CHARACTER_IDS)[number];
export type Direction = (typeof DIRECTIONS)[number];
export type FloorTexture = (typeof FLOOR_TEXTURES)[number];

export interface TilePoint {
  x: number;
  y: number;
}

/** 영어 원문과 학습자를 위한 한국어 번역입니다. */
export interface LocalizedText {
  en: string;
  ko: string;
}

// ---------- 지도 ----------

export interface BuildingPlacement {
  placeId: PlaceId;
  /** 건물 왼쪽 위 타일 좌표입니다. 크기는 BUILDING_SIZE_TILES, 문 위치는 BUILDING_DOOR_OFFSET을 따릅니다. */
  tile: TilePoint;
}

export interface TownMap {
  /** 모든 줄의 길이가 같아야 합니다. 문자는 TOWN_TILE_LEGEND를 따릅니다. */
  layout: string[];
  buildings: BuildingPlacement[];
  /** 게임을 처음 시작할 때 플레이어 위치입니다. */
  spawn: TilePoint;
}

export interface PlaceDefinition {
  id: PlaceId;
  name: LocalizedText;
  /** 장소를 소개하는 한 줄 설명(한국어)입니다. */
  description: string;
  floorTexture: FloorTexture;
  /** 모든 줄의 길이가 같아야 합니다. 문자는 INTERIOR_TILE_LEGEND를 따릅니다. 'E' 출구가 하나 이상 있어야 합니다. */
  layout: string[];
  /** 실내에 들어왔을 때 플레이어 위치입니다. 보통 출구 바로 위 칸입니다. */
  entry: TilePoint;
}

export interface NpcDefinition {
  id: NpcId;
  /** 화면에 표시할 영어 이름입니다. 예: "Mia" */
  name: string;
  role: LocalizedText;
  location: LocationId;
  /** location 지도 기준 타일 좌표입니다. 막히지 않은 칸이어야 합니다. */
  tile: TilePoint;
  facing: Direction;
  /** DIALOGUES의 키입니다. */
  dialogueId: string;
}

// ---------- 대화 ----------

/** best: 자연스럽고 적절함, ok: 통하지만 더 나은 표현이 있음, wrong: 상황에 맞지 않음 */
export type AnswerQuality = 'best' | 'ok' | 'wrong';

export interface VocabEntry {
  /** 영어 단어 또는 표현입니다. 단어장의 고유 키로 사용합니다. */
  term: string;
  meaning: string;
  example?: string;
}

export interface DialogueOption {
  id: string;
  text: LocalizedText;
  quality: AnswerQuality;
  /**
   * 다음 노드 id입니다. null이면 대화가 끝납니다.
   * quality가 'wrong'이면 이 값은 무시되고 같은 노드에서 다시 고릅니다.
   */
  next: string | null;
  /** 선택 후 보여줄 짧은 피드백입니다. 'ok', 'wrong' 선택지에는 반드시 작성합니다. */
  feedback?: LocalizedText;
  /** 이 선택지를 고르면 완료되는 목표 id입니다. 'wrong' 선택지에는 쓰지 않습니다. */
  completesObjective?: string;
}

/** 직접 입력한 답변을 판정하는 규칙입니다. */
export interface FreeInputRule {
  /**
   * 키워드 묶음 목록입니다. 한 묶음의 키워드가 입력에 모두 포함되면 통과합니다.
   * 비교는 소문자, 문장부호 제거, 공백 정리 후 단어 경계 기준으로 합니다.
   */
  accept: string[][];
  /** 통과했을 때 이동할 노드 id입니다. null이면 대화가 끝납니다. */
  next: string | null;
  /** 입력 예시이자 실패 시 보여줄 모범 답안입니다. */
  sample: string;
  completesObjective?: string;
}

export interface DialogueNode {
  id: string;
  /** NPC가 하는 말입니다. */
  line: LocalizedText;
  /** 비어 있으면 이 대사를 보여준 뒤 대화가 끝납니다. */
  options: DialogueOption[];
  freeInput?: FreeInputRule;
  /** 이 노드에서 새로 익히는 표현입니다. 노드가 표시되면 단어장에 추가됩니다. */
  vocab?: VocabEntry[];
  /** 학습 팁(한국어)입니다. 힌트 영역에 표시합니다. */
  tip?: string;
}

export interface DialogueScript {
  id: string;
  npcId: NpcId;
  /** 대화 상황 설명(한국어)입니다. 대화창 상단에 표시합니다. */
  situation: string;
  start: string;
  nodes: Record<string, DialogueNode>;
  /** 이 목표를 먼저 완료해야 대화할 수 있습니다. 완료 전에는 lockedLine만 말합니다. */
  requires?: { objectiveId: string; lockedLine: LocalizedText };
}

// ---------- 미션 ----------

export interface Objective {
  id: string;
  text: LocalizedText;
}

export interface Mission {
  id: string;
  location: LocationId;
  title: string;
  description: string;
  objectives: Objective[];
}
