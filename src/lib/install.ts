/** Chrome's offer to install the application. Other browsers do not make it. */
type Offer = Event & { prompt: () => Promise<{ outcome: "accepted" | "dismissed" }> };

declare global {
  interface Window { installOffer?: Offer | null }
}

const CHANGED = "installoffer";

/** Runs in the page before React, because Chrome may make its offer sooner. */
export const KEEP_OFFER = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.installOffer=e;dispatchEvent(new Event("${CHANGED}"))});
addEventListener("appinstalled",function(){window.installOffer=null;dispatchEvent(new Event("${CHANGED}"))});`;

export function onOffer(listener: () => void): () => void {
  window.addEventListener(CHANGED, listener);
  return () => window.removeEventListener(CHANGED, listener);
}

/** Each offer works once. */
export async function install(): Promise<void> {
  const offer = window.installOffer;
  window.installOffer = null;
  await offer?.prompt();
  window.dispatchEvent(new Event(CHANGED));
}

export const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && navigator.standalone === true);

export type Device = "iphone" | "android" | "computer";

export function device(): Device {
  const { userAgent, maxTouchPoints } = navigator;
  // An iPad says that it is a Mac.
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) return "iphone";
  return /Android/.test(userAgent) ? "android" : "computer";
}
