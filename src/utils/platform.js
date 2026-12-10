// Best-effort iOS / iPadOS detection.
//
// Google Drive's OAuth (Google Identity Services popup) is unreliable inside
// iOS Safari / standalone PWAs, so the whole Drive-backup feature is hidden on
// iOS and kept on Android + desktop. All iOS browsers are WebKit and carry
// iPhone/iPad/iPod in the UA; iPadOS 13+ in desktop mode instead reports as
// "MacIntel", so a touch-capable "Mac" is treated as an iPad (real Macs have no
// touchscreen, so maxTouchPoints > 1 there means iPad).
export function isIOS() {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  if (/\b(iPhone|iPad|iPod)\b/.test(ua)) return true
  return navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1
}
