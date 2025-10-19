import { useEffect } from 'react';

/**
 * The callback function `cb` will be invoked in `delay` milliseconds if no re-render is triggered.
 *
 * @param {() => void} cb The callback to call after the delay.
 * @param {number} delay A number of milliseconds to wait before calling the callback.
 */
export function useDebounce(cb: () => void, delay = 500): void {
  useEffect(() => {
    const timeoutId = setTimeout(() => cb(), delay);

    return () => {
      clearTimeout(timeoutId);
    }
  }, [cb, delay]);
}
