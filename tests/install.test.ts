import { describe, expect, it } from "vitest";
import { inChrome, inSafari, placeOf } from "@/lib/install-place";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko)";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36";

describe("placeOf", () => {
  it.each([
    ["iphone-safari", `${IPHONE} Version/26.1 Mobile/15E148 Safari/604.1`],
    ["iphone-chrome", `${IPHONE} CriOS/145.0.0.0 Mobile/15E148 Safari/604.1`],
    ["iphone-other", `${IPHONE} FxiOS/145.0 Mobile/15E148 Safari/605.1.15`],
    ["iphone-app", `${IPHONE} Mobile/15E148 Instagram 400.0.0.0 (iPhone15,2; iOS 18_7)`],
    ["iphone-app", `${IPHONE} Mobile/15E148`],
    ["iphone-app", `${IPHONE} GSA/390.0 Mobile/15E148 Safari/604.1`],
    ["android-prompt", `${ANDROID} Chrome/145.0.0.0 Mobile Safari/537.36`],
    ["android-samsung", `${ANDROID} SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36`],
    ["android-firefox", "Mozilla/5.0 (Android 15; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0"],
    ["android-app", "Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/145.0.0.0 Mobile Safari/537.36"],
    ["android-app", `${ANDROID} Version/4.0 Chrome/145.0.0.0 Mobile Safari/537.36 WhatsApp/2.26`],
    ["computer-prompt", WINDOWS],
    ["computer-edge", `${WINDOWS} Edg/145.0.0.0`],
    ["mac-safari", MAC],
    ["windows-firefox", "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:145.0) Gecko/20100101 Firefox/145.0"],
    ["computer-other", "Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0"],
  ])("%s", (place, userAgent) => expect(placeOf(userAgent)).toBe(place));

  it("tells an iPad from a Mac", () => expect(placeOf(MAC, 5)).toBe("iphone-safari"));
});

it("opens the link in another browser", () => {
  expect(inChrome("https://quitt.example/instalar")).toBe("intent://quitt.example/instalar#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fquitt.example%2Finstalar;end");
  expect(inSafari("https://quitt.example/instalar")).toBe("x-safari-https://quitt.example/instalar");
});
