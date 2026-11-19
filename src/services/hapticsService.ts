import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

/**
 * Global chronometry hardware lock.
 * Strictly blocks any vibration/haptics during active SART, PVT-B, Task-Switch,
 * Quiet Eye, Anti-Saccade, and Spatial N-Back windows to protect reaction-time purity.
 */
let chronometryActiveLock = false;

export function setChronometryHapticsLock(locked: boolean): void {
  chronometryActiveLock = locked;
}

export function isChronometryHapticsLocked(): boolean {
  return chronometryActiveLock;
}

export async function triggerLightClinicalHaptic(): Promise<void> {
  if (chronometryActiveLock) return;
  if (!Capacitor.isNativePlatform()) return;
  try {
    await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    // Ignore on unsupported devices
  }
}

export async function triggerSelectionHaptic(): Promise<void> {
  if (chronometryActiveLock) return;
  if (!Capacitor.isNativePlatform()) return;
  try {
    await Haptics.selectionChanged();
  } catch {
    // Ignore on unsupported devices
  }
}
