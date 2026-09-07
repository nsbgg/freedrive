import { authModal } from "./components/authModal.js";
import { accountPanel } from "./components/accountPanel.js";
import { authManager } from "./components/auth.js";

import {
  APPEARANCE_MODES,
  DEFAULT_OVERPASS_ENDPOINT,
  DEFAULT_LOCATION_ACCURACY_METERS,
  DEFAULT_SETTINGS,
  FOCUS_STYLE_URL,
  MAP_CENTER,
  MAX_ACCURACY_RING_RADIUS_PX,
  MIN_ACCURACY_RING_RADIUS_PX,
  MINIMAL_3D_DARK_URL,
  MINIMAL_3D_LIGHT_URL,
  NAVIGATION_PITCH,
  OSM_RASTER_STYLE,
  SETTINGS_STORAGE_KEY,
  SPEED_LIMIT_FETCH_RATE_MS,
  START_POSITION,
  START_HEADING,
  USER_MARKER_BOTTOM_OFFSET_SVH,
  VIEW_MODES,
} from "./core/constants.js";
import {
  findBestSpeedEstimate,
  findBestSpeedLimit,
  matchesAny,
  parseSpeed,
} from "./core/geo.js";
import { TRANSLATIONS } from "./core/i18n.js";
import {
  clamp,
  lerp,
  lerpAngle,
  normalizeHeading,
  shortestAngleDelta,
  timeout,
} from "./core/math.js";
import { enableAlwaysOn } from "./core/screen.js";
import type {
  LngLat,
  OverpassWay,
  AppState,
  AppSettings,
  AppLanguage,
  AppearanceMode,
  ViewMode,
} from "./core/types.js";

const state: AppState = {
  map: null,
  marker: null,
  pulseMarker: null,
  currentView: "detailed",
  useDemo: true,
  animationFrameId: 0,
  isSwitchingStyle: false,
  lastSpeedLimitFetch: 0,
  lastSpeedLimitFetchPosition: null,
  lastSpeedSampleAt: 0,
  renderedHeading: 0,
  renderedPosition: null,
  renderedZoom: 17,
  smoothedSpeed: 0,
  speedLimit: 50,
  locationAccuracy: DEFAULT_LOCATION_ACCURACY_METERS,
  targetHeading: 0,
  targetPosition: null,
  targetZoom: 17,
  settings: loadSettings(),
  currentAppearance: "light",
  themeMediaQuery: null,
  themeRefreshTimerId: null,
  userInteracting: false,
  deviatedFromCenter: false,
};

type TranslationKey = keyof (typeof TRANSLATIONS)["de"];
state.currentView = resolveEffectiveViewMode(state.settings.preferredView);

const elements = {
  currentSpeed: document.querySelector<HTMLElement>("#currentSpeed"),
  speedLimitValue: document.querySelector<HTMLElement>("#speedLimitValue"),
  recenterButton: document.querySelector<HTMLButtonElement>("#recenterButton"),
  viewMenuButton: document.querySelector<HTMLButtonElement>("#viewMenuButton"),
  viewMenuPanel: document.querySelector<HTMLElement>("#viewMenuPanel"),
  languageSelect:
    document.querySelector<HTMLSelectElement>("#settingsLanguage"),
  appearanceSelect: document.querySelector<HTMLSelectElement>(
    "#settingsAppearance",
  ),
  endpointInput: document.querySelector<HTMLInputElement>(
    "#settingsOverpassEndpoint",
  ),
  endpointClientIdInput: document.querySelector<HTMLInputElement>(
    "#settingsOverpassClientId",
  ),
  endpointClientSecretInput: document.querySelector<HTMLInputElement>(
    "#settingsOverpassClientSecret",
  ),
  speedWarningEnabledInput: document.querySelector<HTMLInputElement>(
    "#settingsSpeedWarningEnabled",
  ),
  estimateSpeedLimitInput: document.querySelector<HTMLInputElement>(
    "#settingsEstimateSpeedLimit",
  ),
  terrainEnabledInput: document.querySelector<HTMLInputElement>(
    "#settingsTerrainEnabled",
  ),
  buildingsEnabledInput: document.querySelector<HTMLInputElement>(
    "#settingsBuildingsEnabled",
  ),
  speedWarningOffsetInput: document.querySelector<HTMLInputElement>(
    "#settingsSpeedWarningOffset",
  ),
  preferredViewSelect: document.querySelector<HTMLSelectElement>(
    "#settingsPreferredView",
  ),
  pageDescription: document.querySelector<HTMLMetaElement>(
    'meta[name="description"]',
  ),
  themeColor: document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  ),
};

// Terrain DEMs and building extrusions are not useful at world scale and can
// force WebGL to process a very large amount of geometry. Keep the map in a
// lightweight 2D mode while zoomed out, then restore the user's 3D settings
// when returning to a local view.
const LOW_ZOOM_3D_THRESHOLD = 6;

function isLanguage(value: unknown): value is AppLanguage {
  return value === "de" || value === "en";
}

function isAppearanceMode(value: unknown): value is AppearanceMode {
  return APPEARANCE_MODES.includes(value as AppearanceMode);
}

function isViewMode(value: unknown): value is ViewMode {
  return VIEW_MODES.includes(value as ViewMode);
}

function clampSpeedWarningOffset(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_SETTINGS.speedWarningOffsetKmh;
  }
  return Math.max(0, Math.min(100, Math.round(value)));
}

function loadSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const legacyTopography = (parsed.preferredView as string) === "topography_3d";
    return {
      language: isLanguage(parsed.language)
        ? parsed.language
        : DEFAULT_SETTINGS.language,
      appearance: isAppearanceMode(parsed.appearance)
        ? parsed.appearance
        : DEFAULT_SETTINGS.appearance,
      overpassEndpoint:
        typeof parsed.overpassEndpoint === "string" &&
        parsed.overpassEndpoint.trim()
          ? parsed.overpassEndpoint.trim()
          : DEFAULT_SETTINGS.overpassEndpoint,
      overpassAccessClientId:
        typeof parsed.overpassAccessClientId === "string"
          ? parsed.overpassAccessClientId.trim()
          : DEFAULT_SETTINGS.overpassAccessClientId,
      overpassAccessClientSecret:
        typeof parsed.overpassAccessClientSecret === "string"
          ? parsed.overpassAccessClientSecret.trim()
          : DEFAULT_SETTINGS.overpassAccessClientSecret,
      speedWarningEnabled:
        typeof parsed.speedWarningEnabled === "boolean"
          ? parsed.speedWarningEnabled
          : DEFAULT_SETTINGS.speedWarningEnabled,
      estimateSpeedLimit:
        typeof parsed.estimateSpeedLimit === "boolean"
          ? parsed.estimateSpeedLimit
          : DEFAULT_SETTINGS.estimateSpeedLimit,
      terrainEnabled:
        typeof parsed.terrainEnabled === "boolean"
          ? parsed.terrainEnabled
          : legacyTopography || DEFAULT_SETTINGS.terrainEnabled,
      buildingsEnabled:
        typeof parsed.buildingsEnabled === "boolean"
          ? parsed.buildingsEnabled
          : DEFAULT_SETTINGS.buildingsEnabled,
      speedWarningOffsetKmh: clampSpeedWarningOffset(
        parsed.speedWarningOffsetKmh,
      ),
      preferredView: isViewMode(parsed.preferredView)
        ? parsed.preferredView
        : DEFAULT_SETTINGS.preferredView,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(): void {
  window.localStorage.setItem(
    SETTINGS_STORAGE_KEY,
    JSON.stringify(state.settings),
  );
  void authManager.syncSettingsToAccount(state.settings);
}

init();

async function init(): Promise<void> {
  authManager.handleOAuthRedirect();
  // Do not block map/GPS startup on the profile request. The backend may be
  // slow or temporarily unavailable; the account settings are applied once
  // the request completes.
  const accountSettingsPromise = authManager.restoreFromCookie();
  applySettingsToControls();
  applyTranslations();
  setupAppearanceHandling();
  applyAppearance();
  attachManifestWhenSupported();
  registerServiceWorker();
  setupSpotifyButtons();
  setupAuthenticationControls();
  setupMap();
  setupRecenterButton();
  switchMapStyle();
  setupViewToggle();
  startSpeedStaleWatcher();
  startSpeedLimitStaleWatcher();
  setupSettings();
  tryRealGeolocation();

  const accountSettings = await accountSettingsPromise;
  if (accountSettings) {
    applyAccountSettings(accountSettings);
    applySettingsToControls();
    applyTranslations();
    applyAppearance();
    void switchMapStyle();
  }
  await enableAlwaysOn();
}

/** Apply the server copy to the live device configuration after login. */
function applyAccountSettings(settings: Record<string, any>): void {
  if (isLanguage(settings.language)) state.settings.language = settings.language;
  if (isAppearanceMode(settings.appearance)) {
    state.settings.appearance = settings.appearance;
  }
  if (settings.preferredView === "topography_3d") {
    state.settings.terrainEnabled = true;
  } else if (isViewMode(settings.preferredView)) {
    state.settings.preferredView = settings.preferredView;
    state.currentView = resolveEffectiveViewMode(settings.preferredView);
  }
  if (typeof settings.overpassEndpoint === "string") {
    state.settings.overpassEndpoint = settings.overpassEndpoint.trim();
  }
  if (typeof settings.overpassAccessClientId === "string") {
    state.settings.overpassAccessClientId = settings.overpassAccessClientId.trim();
  }
  if (typeof settings.overpassAccessClientSecret === "string") {
    state.settings.overpassAccessClientSecret = settings.overpassAccessClientSecret.trim();
  }
  if (typeof settings.speedWarningEnabled === "boolean") {
    state.settings.speedWarningEnabled = settings.speedWarningEnabled;
  }
  if (typeof settings.estimateSpeedLimit === "boolean") {
    state.settings.estimateSpeedLimit = settings.estimateSpeedLimit;
  }
  if (typeof settings.terrainEnabled === "boolean") {
    state.settings.terrainEnabled = settings.terrainEnabled;
  }
  if (typeof settings.buildingsEnabled === "boolean") {
    state.settings.buildingsEnabled = settings.buildingsEnabled;
  }
  if (typeof settings.speedWarningOffsetKmh === "number") {
    state.settings.speedWarningOffsetKmh = clampSpeedWarningOffset(
      settings.speedWarningOffsetKmh,
    );
  }

  window.localStorage.setItem(
    SETTINGS_STORAGE_KEY,
    JSON.stringify(state.settings),
  );
  applySettingsToControls();
  applyTranslations();
  applyAppearance();
  if (state.map) void switchMapStyle();
}

function setupAuthenticationControls(): void {
  const loginButton = document.querySelector<HTMLButtonElement>("#loginButton");
  const loginAvatar = document.querySelector<HTMLElement>("#loginAvatar");

  const updateLoginAvatar = (authState: ReturnType<typeof authManager.getState>): void => {
    if (!loginButton || !loginAvatar) return;
    const user = authState.isAuthenticated ? authState.user : undefined;
    loginButton.classList.toggle("is-authenticated", Boolean(user));
    if (!user) {
      loginAvatar.textContent = "";
      loginAvatar.style.backgroundImage = "";
      return;
    }

    const name = user.displayName?.trim() || user.email.split("@")[0] || "?";
    const parts = name.split(/\s+/).filter(Boolean);
    const initials = (parts.length > 1
      ? `${parts[0][0]}${parts[1][0]}`
      : name.slice(0, 2)
    ).toUpperCase();
    let hash = 0;
    for (const character of name) hash = (hash * 31 + character.charCodeAt(0)) | 0;
    const hue = Math.abs(hash) % 360;
    loginAvatar.textContent = user.profilePicture ? "" : initials;
    loginAvatar.style.backgroundImage = user.profilePicture
      ? `url(${user.profilePicture})`
      : `linear-gradient(135deg, hsl(${hue} 65% 45%), hsl(${(hue + 42) % 360} 65% 30%))`;
  };

  authManager.subscribe(updateLoginAvatar);
  document
    .querySelector<HTMLButtonElement>("#loginButton")
    ?.addEventListener("click", () => {
      if (authManager.getState().isAuthenticated) {
        accountPanel.open();
      } else {
        authModal.open("login");
      }
    });
}

function attachManifestWhenSupported(): void {
  if (!window.location.protocol.startsWith("http")) return;
  const manifest = document.createElement("link");
  manifest.rel = "manifest";
  manifest.href = "./manifest.webmanifest";
  document.head.appendChild(manifest);
}

function registerServiceWorker(): void {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./dist/sw.js").catch(() => {
      // Best-effort registration only.
      console.warn("Service worker registration failed");
    });
  }
}

function setupSettings(): void {
  // console.log("Setting up settings controls...");
  elements.languageSelect?.addEventListener("change", () => {
    const nextLanguage = elements.languageSelect?.value;
    if (!isLanguage(nextLanguage)) return;
    state.settings.language = nextLanguage;
    saveSettings();
    applyTranslations();
  });

  elements.appearanceSelect?.addEventListener("change", () => {
    const nextAppearance = elements.appearanceSelect?.value;
    if (!isAppearanceMode(nextAppearance)) return;
    state.settings.appearance = nextAppearance;
    saveSettings();
    applyAppearance();
  });

  elements.preferredViewSelect?.addEventListener("change", () => {
    const nextView = elements.preferredViewSelect?.value;
    if (!isViewMode(nextView)) return;
    state.settings.preferredView = nextView;
    state.currentView = resolveEffectiveViewMode(nextView);
    // console.log("Preferred view changed to:", nextView);
    // console.log("Effective view mode is now:", state.currentView);
    saveSettings();
    applyViewModeButtons();
    void switchMapStyle();
  });

  elements.endpointInput?.addEventListener("change", () => {
    const input = elements.endpointInput;
    if (!input) return;
    const nextEndpoint = input.value.trim();
    state.settings.overpassEndpoint =
      nextEndpoint || DEFAULT_SETTINGS.overpassEndpoint;
    input.value = state.settings.overpassEndpoint;
    saveSettings();
  });

  elements.endpointClientIdInput?.addEventListener("change", () => {
    const input = elements.endpointClientIdInput;
    if (!input) return;
    state.settings.overpassAccessClientId = input.value.trim();
    input.value = state.settings.overpassAccessClientId;
    saveSettings();
  });

  elements.endpointClientSecretInput?.addEventListener("change", () => {
    const input = elements.endpointClientSecretInput;
    if (!input) return;
    state.settings.overpassAccessClientSecret = input.value.trim();
    input.value = state.settings.overpassAccessClientSecret;
    saveSettings();
  });

  elements.speedWarningEnabledInput?.addEventListener("change", () => {
    const input = elements.speedWarningEnabledInput;
    if (!input) return;
    state.settings.speedWarningEnabled = input.checked;
    syncSpeedWarningControls();
    saveSettings();
    updateHud(state.smoothedSpeed, state.speedLimit);
  });

  elements.speedWarningOffsetInput?.addEventListener("change", () => {
    const input = elements.speedWarningOffsetInput;
    if (!input) return;
    const nextOffset = clampSpeedWarningOffset(Number(input.value));
    state.settings.speedWarningOffsetKmh = nextOffset;
    input.value = String(nextOffset);
    saveSettings();
    updateHud(state.smoothedSpeed, state.speedLimit);
  });

  elements.estimateSpeedLimitInput?.addEventListener("change", () => {
    const input = elements.estimateSpeedLimitInput;
    if (!input) return;
    state.settings.estimateSpeedLimit = input.checked;
    saveSettings();

    // Force an immediate recalculation using the current position and heading.
    state.lastSpeedLimitFetch = 0;
    state.lastSpeedLimitFetchPosition = null;
    void maybeFetchSpeedLimit(
      state.targetPosition ?? state.renderedPosition ?? START_POSITION,
      state.locationAccuracy,
      state.targetHeading,
    );
  });

  elements.terrainEnabledInput?.addEventListener("change", () => {
    const input = elements.terrainEnabledInput;
    if (!input) return;
    state.settings.terrainEnabled = input.checked;
    saveSettings();
    void switchMapStyle();
  });

  elements.buildingsEnabledInput?.addEventListener("change", () => {
    const input = elements.buildingsEnabledInput;
    if (!input) return;
    state.settings.buildingsEnabled = input.checked;
    saveSettings();
    void switchMapStyle();
  });
}

function applySettingsToControls(): void {
  if (elements.languageSelect) {
    elements.languageSelect.value = state.settings.language;
  }
  if (elements.appearanceSelect) {
    elements.appearanceSelect.value = state.settings.appearance;
  }
  if (elements.endpointInput) {
    elements.endpointInput.value = state.settings.overpassEndpoint;
  }
  if (elements.endpointClientIdInput) {
    elements.endpointClientIdInput.value =
      state.settings.overpassAccessClientId;
  }
  if (elements.endpointClientSecretInput) {
    elements.endpointClientSecretInput.value =
      state.settings.overpassAccessClientSecret;
  }
  if (elements.speedWarningEnabledInput) {
    elements.speedWarningEnabledInput.checked =
      state.settings.speedWarningEnabled;
  }
  if (elements.estimateSpeedLimitInput) {
    elements.estimateSpeedLimitInput.checked =
      state.settings.estimateSpeedLimit;
  }
  if (elements.terrainEnabledInput) {
    elements.terrainEnabledInput.checked = state.settings.terrainEnabled;
  }
  if (elements.buildingsEnabledInput) {
    elements.buildingsEnabledInput.checked = state.settings.buildingsEnabled;
  }
  if (elements.speedWarningOffsetInput) {
    elements.speedWarningOffsetInput.value = String(
      state.settings.speedWarningOffsetKmh,
    );
  }
  if (elements.preferredViewSelect) {
    elements.preferredViewSelect.value = state.settings.preferredView;
  }
  syncSpeedWarningControls();
  applyViewModeButtons();
}

function syncSpeedWarningControls(): void {
  if (!elements.speedWarningOffsetInput) return;
  elements.speedWarningOffsetInput.disabled =
    !state.settings.speedWarningEnabled;
}

function applyTranslations(): void {
  const copy = TRANSLATIONS[state.settings.language];
  document.documentElement.lang = state.settings.language;
  document.title = copy.pageTitle;
  elements.pageDescription?.setAttribute("content", copy.pageDescription);

  for (const node of document.querySelectorAll<HTMLElement>("[data-i18n]")) {
    const key = node.dataset.i18n as TranslationKey | undefined;
    if (!key) continue;
    node.textContent = copy[key];
  }

  for (const node of document.querySelectorAll<HTMLElement>(
    "[data-i18n-aria]",
  )) {
    const key = node.dataset.i18nAria as TranslationKey | undefined;
    if (!key) continue;
    node.setAttribute("aria-label", copy[key]);
  }

  window.dispatchEvent(new Event("languagechange"));
}

function setupAppearanceHandling(): void {
  if ("matchMedia" in window) {
    state.themeMediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    state.themeMediaQuery.addEventListener("change", () => {
      if (state.settings.appearance === "device") applyAppearance();
    });
  }

  if (state.themeRefreshTimerId) {
    window.clearInterval(state.themeRefreshTimerId);
  }
  state.themeRefreshTimerId = window.setInterval(() => {
    if (state.settings.appearance === "automatic") applyAppearance();
  }, 60_000);
}

function applyAppearance(): void {
  state.currentAppearance = resolveAppearanceMode();
  document.body.dataset.appearance = state.currentAppearance;
  document.documentElement.dataset.appearance = state.currentAppearance;
  elements.themeColor?.setAttribute(
    "content",
    state.currentAppearance === "dark" ? "#101521" : "#f6f2ea",
  );
  applyViewModeButtons();
}

function resolveAppearanceMode(): "light" | "dark" {
  switch (state.settings.appearance) {
    case "light":
      return "light";
    case "dark":
      return "dark";
    case "device":
      return state.themeMediaQuery?.matches ? "dark" : "light";
    case "automatic":
      return isAfterSunsetOrBeforeSunrise() ? "dark" : "light";
    default:
      return "light";
  }
}

function resolveEffectiveViewMode(view: ViewMode): ViewMode {
  if (state.settings.appearance !== "automatic") {
    return view;
  }

  if (view === "minimal_3d_light" || view === "minimal_3d_dark") {
    return isAfterSunsetOrBeforeSunrise()
      ? "minimal_3d_dark"
      : "minimal_3d_light";
  }

  return view;
}

function isAfterSunsetOrBeforeSunrise(): boolean {
  const [lng, lat] =
    state.targetPosition || state.renderedPosition || START_POSITION;
  const now = new Date();
  const sunrise = computeSunEvent(now, lat, lng, true);
  const sunset = computeSunEvent(now, lat, lng, false);
  if (!sunrise || !sunset) {
    const hour = now.getHours();
    return hour < 6 || hour >= 21;
  }
  return now < sunrise || now >= sunset;
}

function computeSunEvent(
  date: Date,
  latitude: number,
  longitude: number,
  isSunrise: boolean,
): Date | null {
  const zenith = 90.833;
  const dayOfYear = getDayOfYear(date);
  const lngHour = longitude / 15;
  const approxTime = dayOfYear + ((isSunrise ? 6 : 18) - lngHour) / 24;
  const meanAnomaly = 0.9856 * approxTime - 3.289;
  let trueLongitude =
    meanAnomaly +
    1.916 * Math.sin(toRadians(meanAnomaly)) +
    0.02 * Math.sin(toRadians(2 * meanAnomaly)) +
    282.634;
  trueLongitude = normalizeDegrees(trueLongitude);

  let rightAscension = toDegrees(
    Math.atan(0.91764 * Math.tan(toRadians(trueLongitude))),
  );
  rightAscension = normalizeDegrees(rightAscension);
  const longitudeQuadrant = Math.floor(trueLongitude / 90) * 90;
  const raQuadrant = Math.floor(rightAscension / 90) * 90;
  rightAscension = (rightAscension + longitudeQuadrant - raQuadrant) / 15;

  const sinDeclination = 0.39782 * Math.sin(toRadians(trueLongitude));
  const cosDeclination = Math.cos(Math.asin(sinDeclination));
  const cosHourAngle =
    (Math.cos(toRadians(zenith)) -
      sinDeclination * Math.sin(toRadians(latitude))) /
    (cosDeclination * Math.cos(toRadians(latitude)));

  if (cosHourAngle < -1 || cosHourAngle > 1) return null;

  let hourAngle = isSunrise
    ? 360 - toDegrees(Math.acos(cosHourAngle))
    : toDegrees(Math.acos(cosHourAngle));
  hourAngle /= 15;

  const localMeanTime =
    hourAngle + rightAscension - 0.06571 * approxTime - 6.622;
  const utcHour = normalizeHours(localMeanTime - lngHour);
  const totalMinutes = utcHour * 60;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = Math.floor(totalMinutes % 60);
  const seconds = Math.round((totalMinutes - hours * 60 - minutes) * 60);

  return new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      hours,
      minutes,
      seconds,
    ),
  );
}

function getDayOfYear(date: Date): number {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const current = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
  );
  return Math.floor((current - start) / 86_400_000);
}

function toRadians(value: number): number {
  return (value * Math.PI) / 180;
}

function toDegrees(value: number): number {
  return (value * 180) / Math.PI;
}

function normalizeDegrees(value: number): number {
  return ((value % 360) + 360) % 360;
}

function normalizeHours(value: number): number {
  return ((value % 24) + 24) % 24;
}

function setupSpotifyButtons(): void {
  document
    .querySelectorAll<HTMLElement>("[data-spotify-link]")
    .forEach((button) => {
      button.addEventListener("click", () => {
        const link = button.getAttribute("data-spotify-link");
        if (!link) return;
        window.location.href = link;
      });
    });
}

function setupMap(): void {
  const map = new maplibregl.Map({
    container: "map",
    style: OSM_RASTER_STYLE,
    center: MAP_CENTER,
    zoom: 14.8,
    pitch: NAVIGATION_PITCH,
    bearing: 0,
    attributionControl: false,
  });

  map.on("load", () => {
    if (state.renderedPosition) return;
    setPosition(START_POSITION, START_HEADING, 8);
    switchMapStyle();
  });

  map.on("style.load", () => {
    applyCurrentStyleEnhancements();
    ensureUserMarkers();
    renderPositionFrame();
    applyViewModeButtons();
    state.isSwitchingStyle = false;
  });

  map.on("render", () => {
    syncMarkerTilt();
  });

  (map as any).on("zoom", () => {
    applyZoomPerformanceMode(map);
  });

  map.on("styleimagemissing", (event: { id: string }) => {
    if (map.hasImage(event.id)) return;
    map.addImage(event.id, {
      width: 1,
      height: 1,
      data: new Uint8Array([0, 0, 0, 0]),
    });
  });

  // Track actual user interaction (mouse/touch events, not map events which can be triggered by code)
  const mapContainer = document.getElementById("map");
  if (mapContainer) {
    const shouldTrackInteraction = () =>
      elements.recenterButton?.classList.contains("hidden") ?? true;

    const handleInteractionStart = () => {
      state.userInteracting = true;
      state.deviatedFromCenter = true;
      if (!shouldTrackInteraction()) return;
      updateRecenterButton();
    };

    const handleInteractionEnd = () => {
      state.userInteracting = false;
      if (!shouldTrackInteraction()) return;
      updateRecenterButton();
    };

    mapContainer.addEventListener("mousedown", handleInteractionStart);
    mapContainer.addEventListener("pointerdown", handleInteractionStart);
    mapContainer.addEventListener("touchstart", handleInteractionStart);
    mapContainer.addEventListener("touchmove", handleInteractionStart, {
      passive: true,
    });
    mapContainer.addEventListener("mouseup", handleInteractionEnd);
    mapContainer.addEventListener("pointercancel", handleInteractionEnd);
    mapContainer.addEventListener("touchend", handleInteractionEnd);
    mapContainer.addEventListener("touchcancel", handleInteractionEnd);
    mapContainer.addEventListener("pointerup", handleInteractionEnd);
    mapContainer.addEventListener("wheel", handleInteractionStart, {
      passive: true,
    });
    mapContainer.addEventListener("dragstart", handleInteractionStart);
    mapContainer.addEventListener("drag", handleInteractionStart);
    mapContainer.addEventListener("scroll", handleInteractionStart);
  }

  maybeFetchSpeedLimit(MAP_CENTER, 15, START_HEADING);
  state.map = map;
}

function setupViewToggle(): void {
  elements.viewMenuButton?.addEventListener("click", (event) => {
    event.stopPropagation();
    const open = elements.viewMenuPanel?.hasAttribute("hidden");
    elements.viewMenuPanel?.toggleAttribute("hidden", !open);
    elements.viewMenuButton?.setAttribute(
      "aria-expanded",
      open ? "true" : "false",
    );
  });

  document
    .querySelectorAll<HTMLElement>("[data-view-mode]")
    .forEach((button) => {
      button.addEventListener("click", () => {
        const nextView = (button.getAttribute("data-view-mode") ||
          "detailed") as
          | "detailed"
          | "focus"
          | "minimal_3d_light"
          | "minimal_3d_dark";
        if (nextView !== state.currentView) {
          state.currentView = nextView;
          state.settings.preferredView = nextView;
          saveSettings();
          void switchMapStyle();
        } else {
          applyViewModeButtons();
        }
        closeViewMenu();
      });
    });

  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Node)) return;
    if (elements.viewMenuPanel?.contains(event.target)) return;
    if (elements.viewMenuButton?.contains(event.target)) return;
    closeViewMenu();
  });
}

function setupRecenterButton(): void {
  let retryTimer: number | null = null;

  const recenter = (attempt = 0): void => {
    state.deviatedFromCenter = false;
    state.userInteracting = false;
    updateRecenterButton();
    startPositionAnimation();

    if (retryTimer !== null) window.clearTimeout(retryTimer);
    retryTimer = window.setTimeout(() => {
      const target = state.targetPosition;
      const center = state.map?.getCenter();
      const cameraBearing = state.map?.getBearing();
      const isCentered =
        !state.deviatedFromCenter &&
        elements.recenterButton?.classList.contains("hidden") &&
        (!target ||
          !center ||
          cameraBearing === undefined ||
          (Math.hypot(center.lng - target[0], center.lat - target[1]) <
            0.0002 &&
            Math.abs(shortestAngleDelta(cameraBearing, state.targetHeading)) <
              2));

      if (!isCentered) {
        // Do not count an in-progress animation as a failed recenter.
        const nextAttempt = state.animationFrameId ? attempt : attempt + 1;
        if (nextAttempt <= 2) recenter(nextAttempt);
      }
    }, 10);
  };

  elements.recenterButton?.addEventListener("click", () => recenter());
}

function closeViewMenu(): void {
  elements.viewMenuPanel?.setAttribute("hidden", "");
  elements.viewMenuButton?.setAttribute("aria-expanded", "false");
}

async function switchMapStyle(): Promise<void> {
  if (!state.map || state.isSwitchingStyle) return;
  state.isSwitchingStyle = true;
  if (state.animationFrameId) {
    window.cancelAnimationFrame(state.animationFrameId);
    state.animationFrameId = 0;
  }

  while (!state.map._loaded || !state.map.style?._loaded) {
    await timeout(100);
  }

  let style;
  switch (state.currentView) {
    case "focus":
      style = FOCUS_STYLE_URL;
      break;
    case "minimal_3d_light":
      style = MINIMAL_3D_LIGHT_URL;
      break;
    case "minimal_3d_dark":
      style = MINIMAL_3D_DARK_URL;
      break;
    default:
      style = OSM_RASTER_STYLE;
  }

  applyCurrentStyleEnhancements();
  ensureUserMarkers();
  renderPositionFrame();
  applyViewModeButtons();
  state.isSwitchingStyle = false;
  startPositionAnimation();
  state.map.once("style.load", () => {
    if (!state.settings.terrainEnabled) disableTerrain(state.map);
    applyZoomPerformanceMode(state.map);
  });
  state.map.once("idle", () => {
    if (!state.settings.terrainEnabled) disableTerrain(state.map);
    applyZoomPerformanceMode(state.map);
  });
  state.map.__freedriveZoomPerformanceMode = undefined;
  state.map.setStyle(style);
}

function applyZoomPerformanceMode(map: any): void {
  const lowZoom = map.getZoom() < LOW_ZOOM_3D_THRESHOLD;

  if (map.__freedriveZoomPerformanceMode === lowZoom) return;
  map.__freedriveZoomPerformanceMode = lowZoom;

  if (lowZoom) {
    // Do this before the browser has to render another low-zoom frame.
    if (typeof map.setTerrain === "function" && map.getTerrain?.()) {
      map.setTerrain(null);
    }
    for (const layer of map.getStyle()?.layers || []) {
      if (layer.type === "fill-extrusion") {
        map.setLayoutProperty(layer.id, "visibility", "none");
      }
    }
    if (map.getPitch() !== 0) map.setPitch(0);
    return;
  }

  if (state.settings.terrainEnabled) enableTerrain(map);
  applyBuildingVisibility(map);
}

function enableTerrain(map: any): void {
  if (!map.getSource("freedrive-terrain")) {
    map.addSource("freedrive-terrain", {
      type: "raster-dem",
      url: "https://tiles.mapterhorn.com/tilejson.json",
      tileSize: 256,
    });
  }
  map.setTerrain({ source: "freedrive-terrain", exaggeration: 1.8 });
  // Ground building extrusions at the terrain surface. Their source minimum
  // height is relative to a flat datum and can make them float on slopes.
  for (const layer of map.getStyle().layers || []) {
    if (layer.type === "fill-extrusion") {
      map.setLayoutProperty(layer.id, "visibility", "visible");
      map.setPaintProperty(layer.id, "fill-extrusion-base", 0);
    }
  }
  if (!map.getLayer("freedrive-terrain-hillshade")) {
    map.addLayer({
      id: "freedrive-terrain-hillshade",
      type: "hillshade",
      source: "freedrive-terrain",
      paint: {
        "hillshade-exaggeration": 0.65,
        "hillshade-illumination-direction": 315,
        "hillshade-illumination-altitude": 45,
      },
    });
  }
  map.easeTo({ pitch: Math.max(map.getPitch(), 75), duration: 500 });
}

function disableTerrain(map: any): void {
  if (typeof map.setTerrain === "function") map.setTerrain(null);
}

function applyBuildingVisibility(map: any): void {
  for (const layer of map.getStyle().layers || []) {
    if (layer.type === "fill-extrusion") {
      map.setLayoutProperty(
        layer.id,
        "visibility",
        state.settings.buildingsEnabled ? "visible" : "none",
      );
    }
  }
}

function applyCurrentStyleEnhancements(): void {
  if (!state.map) return;

  switch (state.currentView) {
    case "focus":
      styleFocusMap(state.map);
      break;
    case "minimal_3d_light":
      styleFocusMap(state.map);
      break;
    case "minimal_3d_dark":
      styleFocusMap(state.map);
      break;
    default:
      setAttribution("© OpenStreetMap contributors");
  }
}

function styleFocusMap(map: any): void {
  setAttribution("© OpenStreetMap contributors © OpenFreeMap");

  const style = map.getStyle();
  for (const layer of style.layers) {
    const id = layer.id.toLowerCase();
    const sourceLayer = String(layer["source-layer"] || "").toLowerCase();
    const key = `${id} ${sourceLayer}`;

    if (layer.type === "symbol") {
      map.setLayoutProperty(layer.id, "visibility", "none");
      continue;
    }

    if (
      matchesAny(key, [
        "poi",
        "shop",
        "bench",
        "bicycle",
        "cycle",
        "path",
        "pedestrian",
        "footway",
        "steps",
        "sidewalk",
      ])
    ) {
      if (map.getLayer(layer.id))
        map.setLayoutProperty(layer.id, "visibility", "none");
    }
  }
}

function ensureUserMarkers(): void {
  if (!state.map) return;
  const markerPosition =
    state.renderedPosition || state.targetPosition || START_POSITION;
  if (!state.pulseMarker) {
    const pulse = document.createElement("div");
    pulse.className = "pulse-ring";
    pulse.innerHTML = '<div class="pulse-ring-visual"></div>';
    state.pulseMarker = new maplibregl.Marker({
      element: pulse,
      anchor: "center",
    });
  }
  if (!state.marker) {
    const markerEl = document.createElement("div");
    markerEl.className = "user-marker";
    markerEl.innerHTML = `
      <div class="user-marker-visual">
        <div class="user-marker-shell"></div>
        <div class="user-marker-arrow"></div>
      </div>
    `;
    state.marker = new maplibregl.Marker({
      element: markerEl,
      anchor: "center",
    });
  }

  state.pulseMarker.setLngLat(markerPosition);
  state.marker.setLngLat(markerPosition);
  state.pulseMarker.addTo(state.map);
  state.marker.addTo(state.map);
  syncMarkerTilt();
}

function syncMarkerTilt(): void {
  if (!state.map) return;

  const pitch = state.map.getPitch();
  const mapBearing = state.map.getBearing();
  const tiltScale = Math.max(0.2, Math.cos((pitch * Math.PI) / 180) ** 1.15);
  const markerRotation = normalizeHeading(state.renderedHeading - mapBearing);
  const markerLiftPx = pitch * 0.12;

  const markerVisual = state.marker
    ?.getElement()
    ?.querySelector(".user-marker-visual");
  if (markerVisual instanceof HTMLElement) {
    markerVisual.style.transform = `translateY(-${markerLiftPx}px) scaleY(${tiltScale})`;
  }

  const markerArrow = state.marker
    ?.getElement()
    ?.querySelector(".user-marker-arrow");
  if (markerArrow instanceof HTMLElement) {
    markerArrow.style.transform = `rotate(${markerRotation}deg)`;
  }

  const pulseVisual = state.pulseMarker
    ?.getElement()
    ?.querySelector(".pulse-ring-visual");
  if (pulseVisual instanceof HTMLElement) {
    pulseVisual.style.transform = `scaleY(${tiltScale})`;
  }

  syncPulseRingSize();
}

function getUserMarkerScreenTarget(): { x: number; y: number } {
  const viewportHeight =
    window.visualViewport?.height || window.innerHeight || 0;
  const viewportWidth = window.visualViewport?.width || window.innerWidth || 0;
  return {
    x: viewportWidth / 2,
    y: viewportHeight - (viewportHeight * USER_MARKER_BOTTOM_OFFSET_SVH) / 100,
  };
}

function syncPulseRingSize(): void {
  if (!state.map || !state.renderedPosition) return;

  const pulseEl = state.pulseMarker?.getElement();
  if (!(pulseEl instanceof HTMLElement)) return;

  const latitude = state.renderedPosition[1];
  const zoom = state.map.getZoom();
  const metersPerPixel =
    (156543.03392 * Math.cos((latitude * Math.PI) / 180)) / 2 ** zoom;
  const radiusPx = clamp(
    state.locationAccuracy / Math.max(metersPerPixel, 0.0001),
    MIN_ACCURACY_RING_RADIUS_PX,
    MAX_ACCURACY_RING_RADIUS_PX,
  );
  const diameterPx = radiusPx * 2;

  pulseEl.style.width = `${diameterPx}px`;
  pulseEl.style.height = `${diameterPx}px`;
}

function setAttribution(text: string): void {
  const attribution = document.getElementById("map-attribution");
  if (attribution) attribution.textContent = text;
}

function applyViewModeButtons(): void {
  document
    .querySelectorAll<HTMLElement>("[data-view-mode]")
    .forEach((button) => {
      button.classList.toggle(
        "active",
        button.getAttribute("data-view-mode") === state.currentView,
      );
    });
}

function getSpeedLimitFetchRateMs(): number {
  return authManager.getState().isAuthenticated ? 1000 : SPEED_LIMIT_FETCH_RATE_MS;
}

const SPEED_LIMIT_MIN_MOVEMENT_METERS = 25;

function hasMovedEnoughForSpeedLimitFetch(coords: LngLat): boolean {
  const previous = state.lastSpeedLimitFetchPosition;
  if (!previous) return true;
  const meanLat = ((previous[1] + coords[1]) / 2) * Math.PI / 180;
  const metersLat = (coords[1] - previous[1]) * 111_320;
  const metersLng = (coords[0] - previous[0]) * 111_320 * Math.cos(meanLat);
  return Math.hypot(metersLat, metersLng) >= SPEED_LIMIT_MIN_MOVEMENT_METERS;
}

function tryRealGeolocation(): void {
  if (!("geolocation" in navigator)) return;

  navigator.geolocation.watchPosition(
    (position) => {
      (console.log("Geolocation update received:", arguments),
        (state.useDemo = false));
      state.lastSpeedSampleAt = Date.now();
      const accuracy = Math.max(
        1,
        position.coords.accuracy || DEFAULT_LOCATION_ACCURACY_METERS,
      );
      const coords: LngLat = [
        position.coords.longitude,
        position.coords.latitude,
      ];
      const isFirstGpsPosition = state.targetPosition === null;
      const headingValue = position.coords.heading;
      const heading =
        typeof headingValue === "number" && Number.isFinite(headingValue)
          ? headingValue
          : 0;
      const rawSpeed = Math.max(0, position.coords.speed || 0) * 3.6;
      const displaySpeed = smoothSpeed(rawSpeed);
      state.locationAccuracy = accuracy;

      updateHud(displaySpeed, state.speedLimit);
      console.log(state.renderedPosition);
      setPosition(coords, heading, displaySpeed);

      // The first real GPS fix must not be throttled by the initial lookup at
      // the map's start position.
      if (isFirstGpsPosition) {
        state.lastSpeedLimitFetch = 0;
        state.lastSpeedLimitFetchPosition = null;
      }
      const clampedAccuracy = clampAccuracy(accuracy);
      void maybeFetchSpeedLimit(coords, clampedAccuracy, heading);
    },
    () => {
      state.useDemo = true;
    },
    {
      // A fast first position is more useful than waiting for a high-
      // accuracy GPS fix. Speed-limit lookups already use a minimum 100 m
      // radius, and subsequent watch updates refine the position.
      enableHighAccuracy: false,
      maximumAge: 30000,
      timeout: 5000,
    },
  );
}

function clampAccuracy(accuracy: number): number {
  const MAX_ACCURACY_METERS = 40;
  if (accuracy <= 0) return DEFAULT_LOCATION_ACCURACY_METERS;
  if (accuracy <= DEFAULT_LOCATION_ACCURACY_METERS * 2) return accuracy;
  // Reduce the accuracy to avoid fetching too many ways from Overpass API.
  // But still allow a larger radius for fetching speed limits when the accuracy is very poor.
  if (accuracy < MAX_ACCURACY_METERS * 4) return accuracy / 4;
  if (accuracy > MAX_ACCURACY_METERS * 4) return MAX_ACCURACY_METERS;
  return accuracy;
}

function startSpeedStaleWatcher(): void {
  window.setInterval(() => {
    if (state.useDemo || state.lastSpeedSampleAt === 0) return;
    if (Date.now() - state.lastSpeedSampleAt <= 1000) return;
    if (elements.currentSpeed) elements.currentSpeed.textContent = "-";
    document.body.classList.remove("speed-warning");
  }, 250);
}

function startSpeedLimitStaleWatcher(): void {
  window.setInterval(() => {
    if (state.lastSpeedLimitFetch === 0) return;
    const timeSinceLastFetch = Date.now() - state.lastSpeedLimitFetch;
    const isStale = timeSinceLastFetch >= 60_000; // 1 minute
    const speedWarningShell =
      document.querySelector<HTMLElement>(".speed-limit-shell");

    if (isStale) {
      speedWarningShell?.classList.add("stale");
    } else {
      speedWarningShell?.classList.remove("stale");
    }
  }, 500);
}

function setPosition(coords: LngLat, heading: number, speed: number): void {
  state.targetPosition = coords;
  state.targetHeading = normalizeHeading(heading);
  state.targetZoom = speed > 75 ? 15.7 : 17;

  if (!state.renderedPosition) {
    // First time: set rendered to target and render immediately
    state.renderedPosition = [...coords];
    state.renderedHeading = state.targetHeading;
    state.renderedZoom = state.targetZoom;
    //   state.deviatedFromCenter = false;
    //   updateRecenterButton();
    //   renderPositionFrame();
    // } else if (state.map && !state.isSwitchingStyle) {
    // GPS updated: sync rendered to target immediately, reset deviation flag
    state.renderedPosition = [...coords];
    state.renderedHeading = state.targetHeading;
    state.renderedZoom = state.targetZoom;
    state.deviatedFromCenter = false;
    updateRecenterButton();
    renderPositionFrame();
  }

  startPositionAnimation();
}

function startPositionAnimation(): void {
  if (state.animationFrameId) return;

  const tick = (): void => {
    state.animationFrameId = 0;
    if (!state.targetPosition || !state.renderedPosition) return;

    const nextLng = lerp(
      state.renderedPosition[0],
      state.targetPosition[0],
      0.18,
    );
    const nextLat = lerp(
      state.renderedPosition[1],
      state.targetPosition[1],
      0.18,
    );
    const nextHeading = lerpAngle(
      state.renderedHeading,
      state.targetHeading,
      0.18,
    );
    const nextZoom = lerp(state.renderedZoom, state.targetZoom, 0.14);

    state.renderedPosition = [nextLng, nextLat];
    state.renderedHeading = nextHeading;
    state.renderedZoom = nextZoom;
    renderPositionFrame();

    const positionSettled =
      Math.abs(nextLng - state.targetPosition[0]) < 0.000005 &&
      Math.abs(nextLat - state.targetPosition[1]) < 0.000005;
    const headingSettled =
      Math.abs(shortestAngleDelta(nextHeading, state.targetHeading)) < 0.5;
    const zoomSettled = Math.abs(nextZoom - state.targetZoom) < 0.02;

    if (!positionSettled || !headingSettled || !zoomSettled) {
      state.animationFrameId = window.requestAnimationFrame(tick);
      return;
    }

    state.renderedPosition = [...state.targetPosition];
    state.renderedHeading = state.targetHeading;
    state.renderedZoom = state.targetZoom;
    renderPositionFrame();
  };

  state.animationFrameId = window.requestAnimationFrame(tick);
}

function updateRecenterButton(): void {
  console.log("User interacting:", state.userInteracting);
  console.log("User deviated from center:", state.deviatedFromCenter);
  if (state.deviatedFromCenter) {
    elements.recenterButton?.classList.remove("hidden");
  } else {
    elements.recenterButton?.classList.add("hidden");
  }
}

function renderPositionFrame(): void {
  if (!state.map || state.isSwitchingStyle || !state.renderedPosition) return;

  state.marker?.setLngLat(state.renderedPosition);
  state.pulseMarker?.setLngLat(state.renderedPosition);
  syncMarkerTilt();

  // Skip map repositioning when user is interacting or has deviated from center
  if (state.userInteracting || state.deviatedFromCenter) return;

  state.map.jumpTo({
    center: state.renderedPosition,
    bearing: state.renderedHeading,
    zoom: state.renderedZoom,
    pitch: NAVIGATION_PITCH,
  });

  const targetPoint = getUserMarkerScreenTarget();
  const projectedPoint = state.map.project(state.renderedPosition);
  const deltaX = targetPoint.x - projectedPoint.x;
  const deltaY = targetPoint.y - projectedPoint.y;

  if (Math.abs(deltaX) > 0.5 || Math.abs(deltaY) > 0.5) {
    state.map.panBy([deltaX, deltaY], { animate: false });
  }
}

async function maybeFetchSpeedLimit(
  coords: LngLat,
  accuracy: number,
  heading: number,
): Promise<void> {
  if (!window.location.protocol.startsWith("http")) return;
  // console.log("refreshing speed limit");
  const now = Date.now();
  if (!hasMovedEnoughForSpeedLimitFetch(coords)) return;
  if (now - state.lastSpeedLimitFetch < getSpeedLimitFetchRateMs()) return;
  state.lastSpeedLimitFetch = now;
  state.lastSpeedLimitFetchPosition = [...coords];

  const speedLimitShell =
    document.querySelector<HTMLElement>(".speed-limit-shell");
  try {
    const customOverpassEndpoint =
      state.settings.overpassEndpoint.trim() &&
      state.settings.overpassEndpoint.trim() !== DEFAULT_OVERPASS_ENDPOINT;

    // The local import is the default source. A user-provided endpoint is
    // intentionally preferred so private/company Overpass instances remain
    // usable even when the local database is populated.
    if (!customOverpassEndpoint) {
      const localResponse = await fetch(
        `/api/speedlimits?lng=${encodeURIComponent(coords[0])}&lat=${encodeURIComponent(coords[1])}&radius=${encodeURIComponent(Math.max(accuracy, 100))}`,
      );
      if (localResponse.ok) {
        const localData = (await localResponse.json()) as { elements?: OverpassWay[] };
        applySpeedLimitData(localData, coords, heading, speedLimitShell);
        return;
      }
      throw new Error(`Local speed-limit database request failed with status ${localResponse.status}`);
    }

    const query = `
      [out:json][timeout:5];
      way(around:${accuracy},${coords[1]},${coords[0]})["highway"];
      out tags geom;
    `;

    const response = await fetch("/api/overpass", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authManager.getCsrfHeader(),
      },
      body: JSON.stringify({
        endpoint: state.settings.overpassEndpoint,
        query,
        clientId: state.settings.overpassAccessClientId,
        clientSecret: state.settings.overpassAccessClientSecret,
      }),
    });
    if (!response.ok) {
      speedLimitShell?.classList.add("error");
      throw new Error(
        `Overpass API request failed with status ${response.status}`,
      );
    }
    speedLimitShell?.classList.remove("error");
    const data = (await response.json()) as { elements?: OverpassWay[] };
    applySpeedLimitData(data, coords, heading, speedLimitShell);
  } catch {
    console.warn("Speed limit fetch failed");
    speedLimitShell?.classList.add("error");
  }
}

function applySpeedLimitData(
  data: { elements?: OverpassWay[] },
  coords: LngLat,
  heading: number,
  speedLimitShell: HTMLElement | null,
): void {
    const limit = findBestSpeedLimit(
      data.elements || [],
      coords,
      heading,
      state.speedLimit,
    );
    // console.log("Speed limit fetched:", limit);
    if (limit && limit !== null) {
      state.speedLimit = limit;
      speedLimitShell?.classList.remove("unknown", "stale");
      updateHud(state.smoothedSpeed, state.speedLimit);
    }
    if (limit === null) {
      state.speedLimit = 0;
      // console.log("No speed limit found, setting to " + state.speedLimit);
      // console.log("Speed limit fetched:", state.speedLimit);
      //TODO: estimate speed limit based on road type and other factors, but gray out the speed limit value to indicate it's an estimate
      if (!speedLimitShell?.classList.contains("unknown")) {
        speedLimitShell?.classList.add("unknown");
        // console.log("Speed limit is unknown, adding unknown class");
      }

      if (state.settings.estimateSpeedLimit) {
        state.speedLimit = findBestSpeedEstimate(
          data.elements || [],
          coords,
          heading,
        );
      }
      if (state.speedLimit === 999) {
        speedLimitShell?.classList.add("unlimited");
      }

      updateHud(state.smoothedSpeed, state.speedLimit);
    }
}

function updateHud(speed: number, speedLimit: number): void {
  state.smoothedSpeed = speed;
  if (
    elements.currentSpeed &&
    elements.currentSpeed.textContent !== String(speed)
  )
    elements.currentSpeed.textContent = Math.round(speed).toString();
  if (
    elements.speedLimitValue &&
    elements.speedLimitValue.textContent !== String(speedLimit)
  ) {
    elements.speedLimitValue.parentElement?.classList.remove("glow");
    void elements.speedLimitValue.parentElement?.offsetWidth; // Trigger reflow
    elements.speedLimitValue.parentElement?.classList.add("glow");

    // add animation for changed speed limit
    elements.speedLimitValue.textContent = speedLimit
      ? String(speedLimit)
      : "-";
  }
  document.body.classList.toggle(
    "speed-warning",
    Boolean(speedLimit && speed > speedLimit + 5),
  );
}

function smoothSpeed(nextSpeed: number): number {
  state.smoothedSpeed = state.smoothedSpeed * 0.72 + nextSpeed * 0.28;
  return state.smoothedSpeed;
}
