export type LngLat = [number, number];

export interface OverpassGeometryPoint {
  lon: number;
  lat: number;
}

export interface OverpassWay {
  geometry?: OverpassGeometryPoint[];
  tags?: {
    maxspeed?: string;
    "maxspeed:type"?: string;
    highway?: string;
  };
}

export type ViewMode =
  | "detailed"
  | "focus"
  | "minimal_3d_light"
  | "minimal_3d_dark";

export type AppLanguage = "de" | "en";

export type AppearanceMode = "light" | "dark" | "device" | "automatic";

export interface AppSettings {
  language: AppLanguage;
  appearance: AppearanceMode;
  overpassEndpoint: string;
  overpassAccessClientId: string;
  overpassAccessClientSecret: string;
  speedWarningEnabled: boolean;
  estimateSpeedLimit: boolean;
  terrainEnabled: boolean;
  buildingsEnabled: boolean;
  speedWarningOffsetKmh: number;
  preferredView: ViewMode;
}

export interface AppState {
  map: any | null;
  marker: any | null;
  pulseMarker: any | null;
  currentView: ViewMode;
  useDemo: boolean;
  animationFrameId: number;
  isSwitchingStyle: boolean;
  lastSpeedLimitFetch: number;
  lastSpeedLimitFetchPosition: LngLat | null;
  lastSpeedSampleAt: number;
  renderedHeading: number;
  renderedPosition: LngLat | null;
  renderedZoom: number;
  smoothedSpeed: number;
  speedLimit: number;
  locationAccuracy: number;
  targetHeading: number;
  targetPosition: LngLat | null;
  targetZoom: number;
  settings: AppSettings;
  currentAppearance: "light" | "dark";
  themeMediaQuery: MediaQueryList | null;
  themeRefreshTimerId: number | null;
  userInteracting: boolean;
  deviatedFromCenter: boolean;
}
