import { create } from 'zustand';
import { useGameStore } from '../game/gameStore';
import { placePlayer } from '../game/playerPose';
import { MODELS } from '../world/modelCatalog';
import type { BoxCollider } from '../world/placement';
import { advanceTaxi, departTaxi, initialTaxiState, TAXI_LANE_Z, type TaxiState } from './taxi';

/** 택시에서 내리면 서는 북쪽 인도 위치 */
const GET_OFF_Z = -6.2;
const FACING_NORTH = Math.PI;

/** 매 프레임 바뀌는 택시 위치. 렌더링을 일으키지 않도록 저장소 밖에 둔다. */
let taxi: TaxiState = initialTaxiState();

export function currentTaxi(): TaxiState {
  return taxi;
}

interface TaxiRideState {
  isPlayerAboard: boolean;
  isDriving: boolean;
  standIndex: number;
  destinationIndex: number | null;
}

/** 화면 안내에 쓰는 택시 상태. 출발·도착처럼 바뀔 때만 갱신한다. */
export const useTaxiRideStore = create<TaxiRideState>(() => ({
  isPlayerAboard: false,
  isDriving: false,
  standIndex: taxi.standIndex,
  destinationIndex: null,
}));

function publishTaxiStatus(isPlayerAboard: boolean) {
  useTaxiRideStore.setState({
    isPlayerAboard,
    isDriving: taxi.destinationIndex !== null,
    standIndex: taxi.standIndex,
    destinationIndex: taxi.destinationIndex,
  });
}

/** 정차한 택시에 타고 다른 정류장으로 출발한다. */
export function boardTaxi() {
  const { phase } = useGameStore.getState();
  if (phase !== 'EXPLORE' || taxi.destinationIndex !== null) {
    return;
  }
  taxi = departTaxi(taxi);
  useGameStore.setState({ phase: 'RIDING_TAXI', nearbyInteractionId: null, seatedAt: null });
  publishTaxiStatus(true);
}

/** 정류장에 선 택시에서 내려 인도에 선다. */
export function getOffTaxi() {
  const { isPlayerAboard } = useTaxiRideStore.getState();
  if (!isPlayerAboard || taxi.destinationIndex !== null) {
    return;
  }
  placePlayer(taxi.x, GET_OFF_Z, FACING_NORTH);
  useGameStore.setState({ phase: 'EXPLORE' });
  publishTaxiStatus(false);
}

/** 한 프레임만큼 택시를 움직인다. 손님이 타 있으면 카메라가 따라오도록 플레이어도 함께 옮긴다. */
export function stepTaxi(delta: number) {
  const wasDriving = taxi.destinationIndex !== null;
  taxi = advanceTaxi(taxi, delta);
  const { isPlayerAboard } = useTaxiRideStore.getState();
  if (isPlayerAboard) {
    placePlayer(taxi.x, TAXI_LANE_Z, taxi.facing);
  }
  if (wasDriving && taxi.destinationIndex === null) {
    publishTaxiStatus(isPlayerAboard);
  }
}

export function taxiCollider(): BoxCollider {
  const [width, length] = MODELS.taxi.footprint;
  return {
    minX: taxi.x - length / 2,
    maxX: taxi.x + length / 2,
    minZ: TAXI_LANE_Z - width / 2,
    maxZ: TAXI_LANE_Z + width / 2,
  };
}
