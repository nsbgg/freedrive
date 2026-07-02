import type { AppearanceMode, AppSettings, LngLat, ViewMode } from "./types";

export const MAP_CENTER: LngLat = [7.60306, 50.3628];
export const START_POSITION: LngLat = [7.60306, 50.3628];
export const SETTINGS_STORAGE_KEY = "freedrive.settings";
export const DEFAULT_OVERPASS_ENDPOINT =
  "https://overpass-api.de/api/interpreter";
export const SPEED_LIMIT_FETCH_RATE_MS = 1500;
export const USER_MARKER_BOTTOM_OFFSET_SVH = 77;
export const NAVIGATION_PITCH = 69;
export const DEFAULT_LOCATION_ACCURACY_METERS = 12;
export const MIN_ACCURACY_RING_RADIUS_PX = 8;
export const MAX_ACCURACY_RING_RADIUS_PX = 120;

export const SPEED_FALLBACKS: Record<string, number | null> = {
  "DE:urban": 50,
  "DE:rural": 100,
  "DE:motorway": 130,
  walk: 7,
  signals: null,
};

export const OSM_RASTER_STYLE = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
    },
  },
  layers: [
    {
      id: "background",
      type: "background",
      paint: {
        "background-color": "#f3f1ec",
      },
    },
    {
      id: "tiles-default",
      type: "raster",
      source: "osm",
      paint: {
        "raster-brightness-max": 1,
        "raster-brightness-min": 0,
        "raster-saturation": 0,
        "raster-contrast": 0,
        "raster-fade-duration": 0,
      },
    },
  ],
} as const;

export const FOCUS_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
export const MINIMAL_3D_LIGHT_URL = "../../themes/3d_minimal_light.json";
export const MINIMAL_3D_DARK_URL = "../../themes/3d_minimal_dark.json";

export const DEFAULT_SETTINGS: AppSettings = {
  language: "de",
  appearance: "light",
  overpassEndpoint: DEFAULT_OVERPASS_ENDPOINT,
  overpassAccessClientId: "",
  overpassAccessClientSecret: "",
  speedWarningEnabled: true,
  speedWarningOffsetKmh: 10,
  preferredView: "minimal_3d_light",
};

export const MISSING_STORAGE_SETTINGS: AppSettings = {
  language: "de",
  appearance: "device",
  overpassEndpoint: DEFAULT_OVERPASS_ENDPOINT,
  overpassAccessClientId: "",
  overpassAccessClientSecret: "",
  speedWarningEnabled: true,
  speedWarningOffsetKmh: 10,
  preferredView: "minimal_3d_light",
};

export const VIEW_MODES: ViewMode[] = [
  "detailed",
  "focus",
  "minimal_3d_light",
  "minimal_3d_dark",
];
export const APPEARANCE_MODES: AppearanceMode[] = [
  "light",
  "dark",
  "device",
  "automatic",
];
