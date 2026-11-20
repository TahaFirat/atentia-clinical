import { useEffect, useRef } from 'react';
import { App as CapApp } from '@capacitor/app';

/**
 * Protects active chronometric battery phases (WARMUP_4S, COUNTDOWN_321, RUNNING_25S)
 * from backgrounding, tab hiding, or window focus loss. Fires onInterrupt at most once
 * per active lifecycle and cleans up async Capacitor listeners safely on unmount/reset.
 */
export function useBatteryBackgroundGuard(
  active: boolean,
  onInterrupt: () => void
): void {
  const onInterruptRef = useRef(onInterrupt);
  onInterruptRef.current = onInterrupt;

  useEffect(() => {
    if (!active) return;

    let disposed = false;
    let handled = false;
    let listenerHandle: { remove: () => Promise<void> } | null = null;

    const triggerInterrupt = () => {
      if (disposed || handled) return;
      handled = true;
      onInterruptRef.current();
    };

    void Promise.resolve(
      CapApp.addListener('appStateChange', ({ isActive }) => {
        if (!isActive) {
          triggerInterrupt();
        }
      })
    )
      .then((handle) => {
        if (disposed) {
          void handle.remove().catch(() => undefined);
        } else {
          listenerHandle = handle;
        }
      })
      .catch(() => undefined);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        triggerInterrupt();
      }
    };

    const onWindowBlur = () => {
      triggerInterrupt();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      if (listenerHandle) {
        const handleToRemove = listenerHandle;
        listenerHandle = null;
        void handleToRemove.remove().catch(() => undefined);
      }
    };
  }, [active]);
}
