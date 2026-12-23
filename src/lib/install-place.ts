/**
 * Where somebody opened the application, as far as it matters to install it. `prompt` browsers can show their own
 * window to install it. The others only do it from their menus, and the browsers inside other apps cannot do it at all.
 */
export type Place =
  | "iphone-safari" | "iphone-chrome" | "iphone-other" | "iphone-app"
  | "android-prompt" | "android-samsung" | "android-firefox" | "android-app"
  | "computer-prompt" | "computer-edge" | "mac-safari" | "windows-firefox" | "computer-other";

/** Names that apps add to their own browser. Telegram and a few others do not say who they are. */
const APPS = /FBAN|FBAV|FB_IAB|Instagram|Barcelona|Messenger|WhatsApp|Snapchat|musical_ly|BytedanceWebview|TikTok|Twitter|LinkedInApp|MicroMessenger|Pinterest|Line\/|GSA\//i;

/** `touchPoints` tells an iPad, which says that it is a Mac, from a real one. */
export function placeOf(userAgent: string, touchPoints = 0): Place {
  const has = (pattern: RegExp) => pattern.test(userAgent);
  if (has(/iPhone|iPad|iPod/) || (has(/Macintosh/) && touchPoints > 1)) {
    if (has(APPS) || !has(/Safari\//)) return "iphone-app";
    return has(/CriOS/) ? "iphone-chrome" : has(/FxiOS|EdgiOS|OPT\/|OPiOS|DuckDuckGo|Brave|YaBrowser/) ? "iphone-other" : "iphone-safari";
  }
  if (has(/Android/)) {
    if (has(APPS) || has(/; wv\)/)) return "android-app";
    return has(/Firefox/) ? "android-firefox" : has(/SamsungBrowser/) ? "android-samsung" : "android-prompt";
  }
  if (has(/Firefox/)) return has(/Windows/) ? "windows-firefox" : "computer-other";
  if (has(/Edg\//)) return "computer-edge";
  if (has(/Chrome\//)) return "computer-prompt";
  return has(/Macintosh.*Version\/.*Safari/) ? "mac-safari" : "computer-other";
}

export const canPrompt = (place: Place) => ["android-prompt", "android-samsung", "computer-prompt", "computer-edge"].includes(place);

/** Opens an address in Chrome from another Android browser, or in the same one if Chrome is not there. */
export function inChrome(url: string): string {
  const { host, pathname, protocol } = new URL(url);
  return `intent://${host}${pathname}#Intent;scheme=${protocol.slice(0, -1)};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`;
}

/** Opens an address in Safari from another iPhone app, since iOS 17. Some apps, such as Instagram, block it. */
export const inSafari = (url: string) => `x-safari-${url}`;
