/**
 * Keeps the screen awake while `active` (playing, with the preference on). The
 * browser drops the lock when the page is hidden, so it's asked for again on return.
 * Where the Wake Lock API is missing or refused, nothing happens.
 */

import { useEffect } from "react";

export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let done = false;
    const request = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock.request("screen").then(
        (l) => (done ? void l.release() : (lock = l)),
        () => {}, // refused (e.g. battery saver): the screen may sleep
      );
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, [active]);
}
