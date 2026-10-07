import {
  BUILDING_DOOR_OFFSET,
  BUILDING_SIZE_TILES,
  INTERIOR_TILE_LEGEND,
  NPC_IDS,
  PLACE_IDS,
  TOWN_TILE_LEGEND,
} from '../game/constants';
import type { TileLegendEntry } from '../game/constants';
import type { DialogueScript, LocationId, NpcDefinition, TilePoint } from '../game/types';
import { DIALOGUES, MISSIONS, NPCS, PLACES, TOWN_MAP } from './index';

/**
 * 콘텐츠(지도, NPC, 대화, 미션)가 서로 맞물리는지 검사합니다.
 * Phaser 없이 동작하므로 개발 모드 BootScene과 Node 양쪽에서 실행할 수 있습니다.
 * 문제가 없으면 빈 배열을 돌려줍니다.
 */

type Legend = Record<string, TileLegendEntry>;

/** 말을 걸 수 있는 거리(타일 중심 사이, 타일 단위)입니다. world/InteractionController의 INTERACT_RADIUS와 같습니다. */
const TALK_RADIUS_TILES = 2.3;
const EXIT_CHAR = 'E';
const FOUNTAIN_CHAR = 'O';
const FOUNTAIN_PART_CHAR = 'o';

/** 검사용 지도입니다. walkable은 범례와 건물 자리를 반영한 결과이고, trigger는 밟으면 장면이 바뀌는 칸입니다. */
interface WalkMap {
  width: number;
  height: number;
  walkable: boolean[][];
  trigger: boolean[][];
}

export function validateContent(): string[] {
  const problems: string[] = [];
  const maps = new Map<LocationId, { map: WalkMap; start: TilePoint }>();

  const town = validateTown(problems);
  if (town) maps.set('town', town);
  for (const placeId of PLACE_IDS) {
    const interior = validateInterior(placeId, problems);
    if (interior) maps.set(placeId, interior);
  }

  validateNpcs(maps, problems);
  validateMissions(problems);
  validateDialogues(problems);
  return problems;
}

// ---------- 지도 공통 ----------

/** 줄 길이와 범례를 확인하고, 문제가 없으면 칸별 통과 여부를 만듭니다. */
function readLayout(label: string, layout: readonly string[], legend: Legend, problems: string[]): WalkMap | null {
  if (layout.length === 0) {
    problems.push(`${label}: 지도가 비어 있어요.`);
    return null;
  }
  const width = layout[0].length;
  let usable = true;
  layout.forEach((row, y) => {
    if (row.length !== width) {
      problems.push(`${label}: ${y}번 줄 길이가 ${row.length}이에요. (기대값 ${width})`);
      usable = false;
    }
    [...row].forEach((char, x) => {
      if (!legend[char]) problems.push(`${label}: (${x}, ${y})의 '${char}'는 범례에 없는 문자예요.`);
    });
  });
  if (!usable) return null;

  const walkable = layout.map((row) => [...row].map((char) => legend[char] ? !legend[char].solid : false));
  const trigger = layout.map((row) => [...row].map(() => false));
  return { width, height: layout.length, walkable, trigger };
}

function inBounds(map: WalkMap, tile: TilePoint): boolean {
  return tile.x >= 0 && tile.y >= 0 && tile.x < map.width && tile.y < map.height;
}

function isWalkable(map: WalkMap, tile: TilePoint): boolean {
  return inBounds(map, tile) && map.walkable[tile.y][tile.x];
}

function tileKey(tile: TilePoint): string {
  return `${tile.x},${tile.y}`;
}

function formatTile(tile: TilePoint): string {
  return `(${tile.x}, ${tile.y})`;
}

/**
 * start에서 상하좌우로 걸어서 닿는 칸입니다. blocked 칸(NPC 자리 등)은 지나갈 수 없습니다.
 * trigger 칸은 밟으면 장면이 바뀌므로 도착은 하지만 그 너머로 이어 가지 않습니다.
 */
function reachableFrom(map: WalkMap, start: TilePoint, blocked: ReadonlySet<string> = new Set()): Set<string> {
  const reached = new Set<string>();
  if (!isWalkable(map, start) || blocked.has(tileKey(start))) return reached;
  const queue: TilePoint[] = [start];
  reached.add(tileKey(start));
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (map.trigger[current.y][current.x]) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const next = { x: current.x + dx, y: current.y + dy };
      const key = tileKey(next);
      if (reached.has(key) || blocked.has(key) || !isWalkable(map, next)) continue;
      reached.add(key);
      queue.push(next);
    }
  }
  return reached;
}

// ---------- 마을 ----------

function validateTown(problems: string[]): { map: WalkMap; start: TilePoint } | null {
  const label = '마을 지도';
  const { layout } = TOWN_MAP;
  const map = readLayout(label, layout, TOWN_TILE_LEGEND, problems);
  if (!map) return null;

  validateFountains(label, layout, problems);

  // 건물: 장소마다 하나, 지도 안, 서로 겹치지 않음
  for (const placeId of PLACE_IDS) {
    const count = TOWN_MAP.buildings.filter((building) => building.placeId === placeId).length;
    if (count !== 1) problems.push(`${label}: '${placeId}' 건물이 ${count}개예요. (정확히 1개여야 해요)`);
  }
  const { width: bw, height: bh } = BUILDING_SIZE_TILES;
  TOWN_MAP.buildings.forEach((building, index) => {
    const { x, y } = building.tile;
    if (x < 0 || y < 0 || x + bw > map.width || y + bh > map.height) {
      problems.push(`${label}: '${building.placeId}' 건물 ${formatTile(building.tile)}이 지도 밖으로 나가요.`);
    }
    for (const other of TOWN_MAP.buildings.slice(index + 1)) {
      const overlaps = x < other.tile.x + bw && other.tile.x < x + bw && y < other.tile.y + bh && other.tile.y < y + bh;
      if (overlaps) problems.push(`${label}: '${building.placeId}' 건물과 '${other.placeId}' 건물이 겹쳐요.`);
    }
  });

  // 건물 자리는 막고 출입문 칸만 엽니다. 출입문은 밟으면 실내로 들어가는 칸입니다.
  for (const building of TOWN_MAP.buildings) {
    const door = doorOf(building.tile);
    for (let dy = 0; dy < bh; dy += 1) {
      for (let dx = 0; dx < bw; dx += 1) {
        const tile = { x: building.tile.x + dx, y: building.tile.y + dy };
        if (!inBounds(map, tile)) continue;
        const isDoor = tile.x === door.x && tile.y === door.y;
        map.walkable[tile.y][tile.x] = isDoor;
        map.trigger[tile.y][tile.x] = isDoor;
      }
    }
  }

  const spawn = TOWN_MAP.spawn;
  if (!isWalkable(map, spawn) || map.trigger[spawn.y][spawn.x]) {
    problems.push(`${label}: 시작 위치 ${formatTile(spawn)}가 지나갈 수 있는 칸이 아니에요.`);
    return null;
  }

  const reached = reachableFrom(map, spawn);
  for (const building of TOWN_MAP.buildings) {
    const door = doorOf(building.tile);
    const below = { x: door.x, y: door.y + 1 };
    if (!isWalkable(map, below)) {
      problems.push(`${label}: '${building.placeId}' 출입문 아래 칸 ${formatTile(below)}이 막혀 있어요.`);
    } else if (!reached.has(tileKey(below))) {
      problems.push(`${label}: '${building.placeId}' 출입문 아래 칸 ${formatTile(below)}에 시작 위치에서 갈 수 없어요.`);
    }
  }
  return { map, start: spawn };
}

function doorOf(buildingTile: TilePoint): TilePoint {
  return { x: buildingTile.x + BUILDING_DOOR_OFFSET.x, y: buildingTile.y + BUILDING_DOOR_OFFSET.y };
}

/** 'O'는 오른쪽, 아래, 오른쪽 아래가 'o'여야 하고, 모든 'o'는 어떤 'O'에 속해야 합니다. */
function validateFountains(label: string, layout: readonly string[], problems: string[]): void {
  const charAt = (x: number, y: number): string | undefined => layout[y]?.[x];
  const covered = new Set<string>();
  layout.forEach((row, y) => {
    [...row].forEach((char, x) => {
      if (char !== FOUNTAIN_CHAR) return;
      const parts = [
        { x: x + 1, y },
        { x, y: y + 1 },
        { x: x + 1, y: y + 1 },
      ];
      for (const part of parts) {
        if (charAt(part.x, part.y) === FOUNTAIN_PART_CHAR) covered.add(tileKey(part));
        else problems.push(`${label}: 분수대 ${formatTile({ x, y })}의 ${formatTile(part)} 칸이 '${FOUNTAIN_PART_CHAR}'가 아니에요.`);
      }
    });
  });
  layout.forEach((row, y) => {
    [...row].forEach((char, x) => {
      if (char === FOUNTAIN_PART_CHAR && !covered.has(tileKey({ x, y }))) {
        problems.push(`${label}: ${formatTile({ x, y })}의 '${FOUNTAIN_PART_CHAR}'가 어느 분수대에도 속하지 않아요.`);
      }
    });
  });
}

// ---------- 실내 ----------

function validateInterior(placeId: (typeof PLACE_IDS)[number], problems: string[]): { map: WalkMap; start: TilePoint } | null {
  const place = PLACES[placeId];
  const label = `실내 '${placeId}'`;
  if (!place) {
    problems.push(`${label}: 장소 정의가 없어요.`);
    return null;
  }
  if (place.id !== placeId) problems.push(`${label}: id가 '${place.id}'로 되어 있어요.`);

  const map = readLayout(label, place.layout, INTERIOR_TILE_LEGEND, problems);
  if (!map) return null;

  const exits: TilePoint[] = [];
  place.layout.forEach((row, y) => {
    [...row].forEach((char, x) => {
      if (char !== EXIT_CHAR) return;
      exits.push({ x, y });
      map.trigger[y][x] = true;
    });
  });
  if (exits.length === 0) {
    problems.push(`${label}: 출구 '${EXIT_CHAR}'가 없어요.`);
    return null;
  }

  const entry = place.entry;
  if (!isWalkable(map, entry) || map.trigger[entry.y][entry.x]) {
    problems.push(`${label}: 들어온 위치 ${formatTile(entry)}가 지나갈 수 있는 칸이 아니에요. (출구 위도 안 돼요)`);
    return null;
  }

  const reached = reachableFrom(map, entry);
  if (!exits.some((exit) => reached.has(tileKey(exit)))) {
    problems.push(`${label}: 들어온 위치 ${formatTile(entry)}에서 갈 수 있는 출구가 없어요.`);
  }
  return { map, start: entry };
}

// ---------- NPC ----------

function validateNpcs(maps: Map<LocationId, { map: WalkMap; start: TilePoint }>, problems: string[]): void {
  for (const npcId of NPC_IDS) {
    const count = NPCS.filter((npc) => npc.id === npcId).length;
    if (count !== 1) problems.push(`NPC '${npcId}': 정의가 ${count}개예요. (정확히 1개여야 해요)`);
  }
  for (const npc of NPCS) {
    if (!(NPC_IDS as readonly string[]).includes(npc.id)) problems.push(`NPC '${npc.id}': NPC_IDS에 없는 id예요.`);
  }

  const validLocations: readonly string[] = ['town', ...PLACE_IDS];
  for (const npc of NPCS) {
    if (!validLocations.includes(npc.location)) {
      problems.push(`NPC '${npc.id}': 위치 '${npc.location}'가 올바르지 않아요.`);
      continue;
    }
    const entry = maps.get(npc.location);
    if (!entry) continue; // 지도 문제는 이미 보고했습니다.
    validateNpcPlacement(npc, entry.map, entry.start, problems);
  }
}

function validateNpcPlacement(npc: NpcDefinition, map: WalkMap, start: TilePoint, problems: string[]): void {
  const label = `NPC '${npc.id}' (${npc.location} ${formatTile(npc.tile)})`;
  if (!inBounds(map, npc.tile)) {
    problems.push(`${label}: 지도 밖에 있어요.`);
    return;
  }
  if (!isWalkable(map, npc.tile) || map.trigger[npc.tile.y][npc.tile.x]) {
    problems.push(`${label}: 막힌 칸이나 출입 칸 위에 서 있어요.`);
    return;
  }
  if (npc.tile.x === start.x && npc.tile.y === start.y) {
    problems.push(`${label}: 플레이어 시작 칸에 서 있어요.`);
    return;
  }
  if (npc.location === 'town') {
    for (const building of TOWN_MAP.buildings) {
      const door = doorOf(building.tile);
      if (npc.tile.x === door.x && npc.tile.y === door.y + 1) {
        problems.push(`${label}: '${building.placeId}' 출입문 바로 아래 칸(건물에서 나오는 자리)에 서 있어요.`);
      }
    }
  }

  // NPC 발밑은 충돌 상자로 막히므로 같은 장소의 모든 NPC 칸을 막고 걸어 봅니다.
  const blocked = new Set(NPCS.filter((other) => other.location === npc.location).map((other) => tileKey(other.tile)));
  const reached = reachableFrom(map, start, blocked);
  const talkable = [...reached].some((key) => {
    const [x, y] = key.split(',').map(Number);
    if (map.trigger[y][x]) return false;
    return Math.hypot(x - npc.tile.x, y - npc.tile.y) <= TALK_RADIUS_TILES;
  });
  if (!talkable) problems.push(`${label}: 플레이어가 ${TALK_RADIUS_TILES}칸 안까지 다가갈 수 없어 말을 걸 수 없어요.`);
}

// ---------- 미션 ----------

function allObjectiveIds(): Set<string> {
  return new Set(MISSIONS.flatMap((mission) => mission.objectives.map((objective) => objective.id)));
}

function validateMissions(problems: string[]): void {
  const validLocations: readonly string[] = ['town', ...PLACE_IDS];
  const seenMissions = new Set<string>();
  const seenObjectives = new Set<string>();
  const seenLocations = new Set<string>();
  for (const mission of MISSIONS) {
    if (seenMissions.has(mission.id)) problems.push(`미션 '${mission.id}': id가 중복돼요.`);
    seenMissions.add(mission.id);
    if (!validLocations.includes(mission.location)) problems.push(`미션 '${mission.id}': 위치 '${mission.location}'가 올바르지 않아요.`);
    if (seenLocations.has(mission.location)) problems.push(`미션 '${mission.id}': '${mission.location}'에 미션이 이미 있어요. (장소마다 하나)`);
    seenLocations.add(mission.location);
    if (mission.objectives.length === 0) problems.push(`미션 '${mission.id}': 목표가 없어요.`);
    for (const objective of mission.objectives) {
      if (seenObjectives.has(objective.id)) problems.push(`미션 '${mission.id}': 목표 id '${objective.id}'가 중복돼요.`);
      seenObjectives.add(objective.id);
    }
  }
}

// ---------- 대화 ----------

function validateDialogues(problems: string[]): void {
  const objectiveIds = allObjectiveIds();
  const completed = new Set<string>();

  for (const npc of NPCS) {
    const script = DIALOGUES[npc.dialogueId];
    if (!script) {
      problems.push(`NPC '${npc.id}': 대화 '${npc.dialogueId}'가 DIALOGUES에 없어요.`);
    } else if (script.npcId !== npc.id) {
      problems.push(`NPC '${npc.id}': 대화 '${npc.dialogueId}'의 npcId가 '${script.npcId}'예요.`);
    }
  }

  for (const [key, script] of Object.entries(DIALOGUES)) {
    if (script.id !== key) problems.push(`대화 '${key}': 스크립트 id가 '${script.id}'로 되어 있어요.`);
    if (!NPCS.some((npc) => npc.dialogueId === key)) problems.push(`대화 '${key}': 이 대화를 쓰는 NPC가 없어요.`);
    validateScript(key, script, objectiveIds, completed, problems);
  }

  for (const objectiveId of objectiveIds) {
    if (!completed.has(objectiveId)) problems.push(`목표 '${objectiveId}': 어떤 대화에서도 완료되지 않아요.`);
  }
}

function validateScript(
  key: string,
  script: DialogueScript,
  objectiveIds: ReadonlySet<string>,
  completed: Set<string>,
  problems: string[],
): void {
  const label = `대화 '${key}'`;
  const nodes = script.nodes;
  const hasNode = (id: string): boolean => Object.prototype.hasOwnProperty.call(nodes, id);
  const checkObjective = (where: string, objectiveId: string): void => {
    if (!objectiveIds.has(objectiveId)) problems.push(`${label} ${where}: 목표 '${objectiveId}'가 MISSIONS에 없어요.`);
  };

  if (!hasNode(script.start)) {
    problems.push(`${label}: 시작 노드 '${script.start}'가 없어요.`);
    return;
  }
  if (script.requires) checkObjective('requires', script.requires.objectiveId);

  for (const [nodeKey, node] of Object.entries(nodes)) {
    const where = `노드 '${nodeKey}'`;
    if (node.id !== nodeKey) problems.push(`${label} ${where}: id가 '${node.id}'로 되어 있어요.`);

    const optionIds = new Set<string>();
    for (const option of node.options) {
      const at = `${where} 선택지 '${option.id}'`;
      if (optionIds.has(option.id)) problems.push(`${label} ${at}: 같은 노드에 id가 중복돼요.`);
      optionIds.add(option.id);
      if (option.next !== null && !hasNode(option.next)) problems.push(`${label} ${at}: 다음 노드 '${option.next}'가 없어요.`);
      if (option.quality !== 'best' && (!option.feedback?.en || !option.feedback?.ko)) {
        problems.push(`${label} ${at}: '${option.quality}' 선택지에는 피드백(en, ko)이 있어야 해요.`);
      }
      if (option.completesObjective) {
        if (option.quality === 'wrong') problems.push(`${label} ${at}: 'wrong' 선택지가 목표를 완료하면 안 돼요.`);
        else completed.add(option.completesObjective);
        checkObjective(at, option.completesObjective);
      }
    }
    if (node.options.length > 0 && !node.options.some((option) => option.quality === 'best')) {
      problems.push(`${label} ${where}: 'best' 선택지가 하나도 없어요.`);
    }

    const free = node.freeInput;
    if (free) {
      const at = `${where} 직접 입력`;
      if (free.next !== null && !hasNode(free.next)) problems.push(`${label} ${at}: 다음 노드 '${free.next}'가 없어요.`);
      if (free.accept.length === 0 || free.accept.some((group) => group.length === 0)) {
        problems.push(`${label} ${at}: 비어 있는 키워드 묶음이 있어요.`);
      }
      if (free.completesObjective) {
        completed.add(free.completesObjective);
        checkObjective(at, free.completesObjective);
      }
    }
  }

  // 시작 노드에서 닿는 노드와, 대화가 끝나는 지점에 닿는지 확인합니다.
  const reached = new Set<string>([script.start]);
  const queue = [script.start];
  let canEnd = false;
  while (queue.length > 0) {
    const node = nodes[queue.shift()!];
    const isEndNode = node.options.length === 0 && !node.freeInput;
    if (isEndNode) canEnd = true;
    const nextIds = [
      ...node.options.filter((option) => option.quality !== 'wrong').map((option) => option.next),
      ...(node.freeInput ? [node.freeInput.next] : []),
    ];
    for (const next of nextIds) {
      if (next === null) {
        canEnd = true;
        continue;
      }
      if (!hasNode(next) || reached.has(next)) continue;
      reached.add(next);
      queue.push(next);
    }
  }
  for (const nodeKey of Object.keys(nodes)) {
    if (!reached.has(nodeKey)) problems.push(`${label}: 노드 '${nodeKey}'에 시작 노드에서 닿을 수 없어요.`);
  }
  if (!canEnd) problems.push(`${label}: 시작 노드에서 대화가 끝나는 노드에 닿을 수 없어요.`);
}
