export function deviceLabel(userAgent: string) {
  if (!userAgent) return "Unknown browser";
  const browser = /Edg(?:e|A|iOS)?\//.test(userAgent) ? "Edge"
    : /CriOS\//.test(userAgent) || /Chrome\//.test(userAgent) ? "Chrome"
      : /FxiOS\//.test(userAgent) || /Firefox\//.test(userAgent) ? "Firefox"
        : /Safari\//.test(userAgent) ? "Safari"
          : "Browser";
  const system = /iPhone|iPad|iPod/.test(userAgent) ? "iOS"
    : /Mac OS X|Macintosh/.test(userAgent) ? "macOS"
      : /Windows/.test(userAgent) ? "Windows"
        : /Android/.test(userAgent) ? "Android"
          : /Linux/.test(userAgent) ? "Linux"
            : "";
  return system ? `${browser} on ${system}` : browser;
}

export function isMobileUserAgent(userAgent: string) {
  return /iPhone|iPad|iPod|Android/.test(userAgent);
}

export function isAppleDesktopUserAgent(userAgent: string) {
  return !isMobileUserAgent(userAgent) && /Mac OS X|Macintosh/.test(userAgent);
}
