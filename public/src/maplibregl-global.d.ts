type MapLibreControlPosition =
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

interface MapLibreStyleLayer {
  id: string;
  type: string;
  "source-layer"?: string;
}

interface MapLibreMapStyle {
  layers: MapLibreStyleLayer[];
  _loaded?: boolean;
}

interface MapLibreMapOptions {
  container: string | HTMLElement;
  style: string | object;
  center: [number, number];
  zoom: number;
  pitch?: number;
  bearing?: number;
  attributionControl?: boolean;
}

interface MapLibreMarkerOptions {
  element?: HTMLElement;
  anchor?: string;
}

interface MapLibreAttributionControlOptions {
  compact?: boolean;
  customAttribution?: string;
}

declare namespace maplibre {
  class Map {
    constructor(options: MapLibreMapOptions);
    _loaded?: boolean;
    style?: { _loaded?: boolean };
    addControl(
      control: AttributionControl,
      position?: MapLibreControlPosition,
    ): this;
    on(event: "load" | "style.load" | "render", listener: () => void): this;
    on(
      event: "styleimagemissing",
      listener: (event: { id: string }) => void,
    ): this;
    hasImage(id: string): boolean;
    addImage(
      id: string,
      image: { width: number; height: number; data: Uint8Array },
    ): this;
    getPitch(): number;
    getBearing(): number;
    getCenter(): { lng: number; lat: number };
    getZoom(): number;
    jumpTo(options: {
      center: [number, number];
      bearing: number;
      zoom: number;
      pitch: number;
    }): this;
    project(lngLat: [number, number]): { x: number; y: number };
    panBy(offset: [number, number], options: { animate: boolean }): this;
    setStyle(style: string | object): this;
    getStyle(): MapLibreMapStyle;
    setLayoutProperty(
      layerId: string,
      name: string,
      value: string | number | boolean,
    ): this;
    getLayer(layerId: string): unknown;
  }

  class Marker {
    constructor(options?: MapLibreMarkerOptions);
    setLngLat(lngLat: [number, number]): this;
    addTo(map: Map): this;
    getElement(): HTMLElement;
  }

  class AttributionControl {
    constructor(options?: MapLibreAttributionControlOptions);
  }
}

declare const maplibregl: typeof maplibre;
