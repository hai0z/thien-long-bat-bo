// Native iOS bridge (CoreHaptics + UserDefaults persistence + Touch/iOS detection)

export type HapticStyle = 'tap' | 'hit' | 'crit' | 'cast' | 'ult' | 'reflect' | 'cancel' | 'victory' | 'defeat';

interface WebkitMessageHandler {
  postMessage: (payload: unknown) => void;
}

interface IOSWindow extends Window {
  __TLBB_IOS__?: boolean;
  __TLBB_FORCE_TOUCH__?: boolean;
  __TLBB_INITIAL_SAVE__?: unknown;
  webkit?: {
    messageHandlers?: {
      tlbbHaptic?: WebkitMessageHandler;
      tlbbSave?: WebkitMessageHandler;
    };
  };
}

export function isIOSNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  return !!(window as IOSWindow).__TLBB_IOS__;
}

export function isMobileTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as IOSWindow;
  if (w.__TLBB_IOS__ || w.__TLBB_FORCE_TOUCH__) return true;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  if (/iPhone|iPad|iPod|Android/i.test(ua)) return true;
  if (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1) {
    const minSide = Math.min(window.screen?.width || 9999, window.screen?.height || 9999);
    if (minSide <= 900) return true;
  }
  return false;
}

let lastHitHapticTs = 0;

export function triggerHaptic(style: HapticStyle): void {
  if (typeof window === 'undefined') return;
  if (style === 'hit') {
    const now = performance.now();
    if (now - lastHitHapticTs < 85) return;
    lastHitHapticTs = now;
  }
  const w = window as IOSWindow;
  try {
    w.webkit?.messageHandlers?.tlbbHaptic?.postMessage(style);
  } catch {
    // ignore outside iOS WKWebView
  }
}

export function readNativeInjectedSave(): unknown {
  if (typeof window === 'undefined') return null;
  return (window as IOSWindow).__TLBB_INITIAL_SAVE__ ?? null;
}

export function persistNativeSave(json: string): void {
  if (typeof window === 'undefined') return;
  const w = window as IOSWindow;
  try {
    w.webkit?.messageHandlers?.tlbbSave?.postMessage(json);
  } catch {
    // ignore outside iOS WKWebView
  }
}
