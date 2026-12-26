import { defaultAdAuthI18n, type AdAuthI18n } from "../i18n/create.ts";

export type SessionDevice = {
  browser: "chrome" | "safari" | "firefox" | "edge" | "generic" | "unknown";
  system: string;
};

export function parseSessionDevice(userAgent: string): SessionDevice {
  if (!userAgent) return { browser: "unknown", system: "" };
  const browser = /Edg(?:e|A|iOS)?\//.test(userAgent) ? "edge"
    : /CriOS\//.test(userAgent) || /Chrome\//.test(userAgent) ? "chrome"
      : /FxiOS\//.test(userAgent) || /Firefox\//.test(userAgent) ? "firefox"
        : /Safari\//.test(userAgent) ? "safari"
          : "generic";
  const system = /iPhone|iPad|iPod/.test(userAgent) ? "iOS"
    : /Mac OS X|Macintosh/.test(userAgent) ? "macOS"
      : /Windows/.test(userAgent) ? "Windows"
        : /Android/.test(userAgent) ? "Android"
          : /Linux/.test(userAgent) ? "Linux"
            : "";
  return { browser, system };
}

export function deviceLabel(userAgent: string, i18n: AdAuthI18n = defaultAdAuthI18n) {
  const device = parseSessionDevice(userAgent);
  const browser = device.browser === "unknown" ? i18n.t("unknownBrowser")
    : device.browser === "chrome" ? i18n.t("browserChrome")
      : device.browser === "safari" ? i18n.t("browserSafari")
        : device.browser === "firefox" ? i18n.t("browserFirefox")
          : device.browser === "edge" ? i18n.t("browserEdge")
            : i18n.t("browserGeneric");
  return device.system ? `${browser} · ${device.system}` : browser;
}

export function isMobileUserAgent(userAgent: string) {
  return /iPhone|iPad|iPod|Android/.test(userAgent);
}

export function isAppleDesktopUserAgent(userAgent: string) {
  return !isMobileUserAgent(userAgent) && /Mac OS X|Macintosh/.test(userAgent);
}
