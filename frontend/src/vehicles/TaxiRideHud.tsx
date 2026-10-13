import { useEffect } from 'react';
import { TAXI_STANDS } from './taxi';
import { getOffTaxi, useTaxiRideStore } from './taxiRide';

const GET_OFF_KEY = 'KeyF';

/** 택시를 탄 동안의 안내. 도착하면 F키로 내린다. */
export function TaxiRideHud() {
  const isPlayerAboard = useTaxiRideStore((state) => state.isPlayerAboard);
  const isDriving = useTaxiRideStore((state) => state.isDriving);
  const standIndex = useTaxiRideStore((state) => state.standIndex);
  const destinationIndex = useTaxiRideStore((state) => state.destinationIndex);
  const hasArrived = isPlayerAboard && !isDriving;

  useEffect(() => {
    if (!hasArrived) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === GET_OFF_KEY && !event.repeat) {
        getOffTaxi();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasArrived]);

  if (!isPlayerAboard) {
    return null;
  }
  return (
    <section className="taxi-hud panel" aria-live="polite">
      {isDriving && destinationIndex !== null ? (
        <p>🚕 {TAXI_STANDS[destinationIndex].name}(으)로 가는 중…</p>
      ) : (
        <>
          <p>🚕 {TAXI_STANDS[standIndex].name}에 도착했어요.</p>
          <button type="button" className="primary-button" onClick={getOffTaxi}>
            <kbd>F</kbd> 내리기
          </button>
        </>
      )}
    </section>
  );
}
