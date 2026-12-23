/** The browser's offer to install the application. Only those based on Chrome make it, and never once it is installed. */
type Offer = Event & { prompt: () => Promise<{ outcome: "accepted" | "dismissed" }> };

declare global {
  interface Window {
    installOffer?: Offer | null;
    /** Whether this browser knows that the application is already installed. */
    installedHere?: boolean;
  }
}

const CHANGED = "installoffer";

/** Runs in the page before React, because the browser may make its offer sooner. */
export const KEEP_OFFER = `(function(){var tell=function(){dispatchEvent(new Event("${CHANGED}"))};
addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.installOffer=e;window.installedHere=false;tell()});
addEventListener("appinstalled",function(){window.installOffer=null;window.installedHere=true;tell()});
if(navigator.getInstalledRelatedApps)navigator.getInstalledRelatedApps().then(function(a){if(a.length&&!window.installOffer){window.installedHere=true;tell()}}).catch(function(){})})();`;

export function onOffer(listener: () => void): () => void {
  window.addEventListener(CHANGED, listener);
  return () => window.removeEventListener(CHANGED, listener);
}

/** Resolves with whether there is an offer, waiting a little for one that is still on its way. */
function waitForOffer(ms: number): Promise<boolean> {
  if (window.installOffer) return Promise.resolve(true);
  return new Promise((resolve) => {
    const finish = () => { stop(); clearTimeout(timer); resolve(Boolean(window.installOffer)); };
    const stop = onOffer(finish);
    const timer = setTimeout(finish, ms);
  });
}

/** Browsers only show their window soon after a tap, so a longer wait would be useless. */
const WAIT = 4000;

/** Each offer works once. "none" means that the browser did not make any. */
export async function install(): Promise<"accepted" | "dismissed" | "none"> {
  if (!(await waitForOffer(WAIT))) return "none";
  const offer = window.installOffer!;
  window.installOffer = null;
  try {
    return (await offer.prompt()).outcome;
  } catch {
    return "none";
  } finally {
    window.dispatchEvent(new Event(CHANGED));
  }
}

/** Whether this is the installed application itself. */
export const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && navigator.standalone === true);
