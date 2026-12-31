import { useCallback, useEffect, useState } from 'react';

/**
 * The current time, kept fresh every minute and as soon as the app is opened again (phones pause
 * timers in the background). Both sides use it to spot requests that have gone 3 hours without a
 * provider. The second value refreshes it at once.
 */
export function useNow(): [number, () => void] {
  const [now, setNow] = useState(() => Date.now());
  const refresh = useCallback(() => setNow(Date.now()), []);
  useEffect(() => {
    const interval = setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [refresh]);
  return [now, refresh];
}
