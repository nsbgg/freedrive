type ErrorPageData = {
  status: number;
  title: string;
  headline: string;
  message: string;
  hint: string;
  path: string;
};

type AppearanceMode = "light" | "dark" | "device" | "automatic";

type ErrorPageSettings = {
  language?: "de" | "en";
  appearance: AppearanceMode;
  overpassEndpoint?: string;
  overpassAccessClientId?: string;
  overpassAccessClientSecret?: string;
  speedWarningEnabled?: boolean;
  speedWarningOffsetKmh?: number;
  preferredView?: string;
};

const defaultData: ErrorPageData = {
  status: 500,
  title: "500 - Error",
  headline: "Interner Serverfehler",
  message: "Die Anfrage konnte nicht erfolgreich verarbeitet werden.",
  hint: "Bitte versuche es spaeter erneut.",
  path: window.location.pathname,
};

const statusLabels: Record<number, string> = {
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  500: "Internal Server Error",
  502: "Bad Gateway",
  503: "Service Unavailable",
};

const elements = {
  eyebrow: document.querySelector<HTMLElement>("#errorEyebrow"),
  code: document.querySelector<HTMLElement>("#errorCode"),
  headline: document.querySelector<HTMLElement>("#errorHeadline"),
  message: document.querySelector<HTMLElement>("#errorMessage"),
  hint: document.querySelector<HTMLElement>("#errorHint"),
  metaStatus: document.querySelector<HTMLElement>("#errorMetaStatus"),
  metaPath: document.querySelector<HTMLElement>("#errorMetaPath"),
  retryButton: document.querySelector<HTMLButtonElement>("#retryButton"),
  themeToggleButton: document.querySelector<HTMLButtonElement>("#themeToggleButton"),
  themeToggleIcon: document.querySelector<HTMLElement>("#themeToggleIcon"),
  themeColor: document.querySelector<HTMLMetaElement>('meta[name="theme-color"]'),
};

const SETTINGS_STORAGE_KEY = "freedrive.settings";
const DEFAULT_SETTINGS: Required<ErrorPageSettings> = {
  language: "de",
  appearance: "light",
  overpassEndpoint: "https://overpass-api.de/api/interpreter",
  overpassAccessClientId: "",
  overpassAccessClientSecret:
    "",
  speedWarningEnabled: true,
  speedWarningOffsetKmh: 10,
  preferredView: "minimal_3d_light",
};

init();

function init(): void {
  const data = loadErrorData();
  const statusFamily = resolveStatusFamily(data.status);
  let appearance = resolveAppearanceMode();

  document.body.dataset.status = String(data.status);
  document.body.dataset.statusFamily = statusFamily;
  document.title = data.title;

  elements.eyebrow!.textContent = `HTTP ${data.status} ${statusLabels[data.status] ?? "Error"}`;
  elements.code!.textContent = String(data.status);
  elements.headline!.textContent = data.headline;
  elements.message!.textContent = data.message;
  elements.hint!.textContent = data.hint;
  elements.metaStatus!.textContent = `${data.status} ${statusLabels[data.status] ?? "Error"}`;
  elements.metaPath!.textContent = data.path;

  applyAppearance(appearance, statusFamily);

  elements.retryButton?.addEventListener("click", () => {
    window.location.reload();
  });
  elements.themeToggleButton?.addEventListener("click", () => {
    appearance = appearance === "dark" ? "light" : "dark";
    saveAppearance(appearance);
    applyAppearance(appearance, statusFamily);
  });
}

function loadErrorData(): ErrorPageData {
  const inlineData = parseInlineData();
  const urlStatus = Number(window.location.search ? new URLSearchParams(window.location.search).get("status") : null);
  const status =
    Number.isFinite(inlineData?.status) && inlineData?.status
      ? inlineData.status
      : Number.isFinite(urlStatus) && urlStatus > 0
        ? urlStatus
        : defaultData.status;

  return {
    ...defaultData,
    ...inlineData,
    status,
    path: inlineData?.path || window.location.pathname,
  };
}

function parseInlineData(): Partial<ErrorPageData> | null {
  const node = document.querySelector<HTMLScriptElement>("#error-page-data");
  if (!node?.textContent?.trim()) {
    return null;
  }

  try {
    return JSON.parse(node.textContent) as Partial<ErrorPageData>;
  } catch {
    return null;
  }
}

function resolveStatusFamily(status: number): string {
  return String(Math.max(1, Math.min(5, Math.floor(status / 100))));
}

function resolveAppearanceMode(): "light" | "dark" {
  const settings = loadSettings();

  switch (settings?.appearance) {
    case "light":
      return "light";
    case "dark":
      return "dark";
    default:
      return window.matchMedia?.("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
  }
}

function loadSettings(): ErrorPageSettings | null {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ErrorPageSettings>;
    if (!isAppearanceMode(parsed.appearance)) return null;
    return { appearance: parsed.appearance };
  } catch {
    return null;
  }
}

function saveAppearance(appearance: "light" | "dark"): void {
  const current = loadSettings();
  const nextSettings: Required<ErrorPageSettings> = {
    ...DEFAULT_SETTINGS,
    ...current,
    appearance,
  };
  window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(nextSettings));
}

function isAppearanceMode(value: unknown): value is AppearanceMode {
  return (
    value === "light" ||
    value === "dark" ||
    value === "device" ||
    value === "automatic"
  );
}

function applyAppearance(
  appearance: "light" | "dark",
  statusFamily: string,
): void {
  document.body.dataset.appearance = appearance;
  document.documentElement.dataset.appearance = appearance;

  if (elements.themeColor) {
    elements.themeColor.content = resolveThemeColor(statusFamily, appearance);
  }

  if (elements.themeToggleButton) {
    const nextAppearance = appearance === "dark" ? "light" : "dark";
    const label =
      nextAppearance === "dark"
        ? "Zu dunklem Design wechseln"
        : "Zu hellem Design wechseln";
    elements.themeToggleButton.setAttribute("aria-label", label);
    elements.themeToggleButton.title = label;
  }

  if (elements.themeToggleIcon) {
    elements.themeToggleIcon.textContent = appearance === "dark" ? "☀" : "☾";
  }
}

function resolveThemeColor(
  statusFamily: string,
  appearance: "light" | "dark",
): string {
  if (appearance === "light") {
    return statusFamily === "5"
      ? "#f8e7ea"
      : statusFamily === "4"
        ? "#fbefd9"
        : "#e7f4ef";
  }

  return statusFamily === "5"
    ? "#2a1320"
    : statusFamily === "4"
      ? "#2a2014"
      : "#12211d";
}
