import type { Station } from './orbit';

// Optional terrain check, for Iceland only. The terrain layers and the horizon calculation live
// in a separate repository (github.com/TF5NN/terrain) and are loaded from its published copy
// only when the visitor asks for the check, so the planner itself stays as small as it was.
export const TERRAIN_BASE = 'https://tf5nn.github.io/terrain/v1/';
/** The antenna is taken to be this far above the ground at the spot. */
export const ANTENNA_METRES = 2;

/** The terrain's elevation angle, in degrees, on every `stepDegrees` of true bearing from north. */
export type Horizon = {
  angles: ArrayLike<number>;
  stepDegrees: number;
  groundMetres: number;
  nearestMetres?: number; // ground closer than this was left out
  depth?: unknown; // how far off the ground is, for the shaded drawing (view.js); absent without it
};
/** How close to the station the ground starts to count: 10 m with the 10 m terrain data, 100 m without. */
export const nearestGround = (h: Horizon) => h.nearestMetres ?? 100;

type HorizonOptions = {
  lat: number;
  lon: number;
  antennaMetres: number;
  closeDetail?: boolean;
  depth?: boolean;
  stepDegrees?: number;
};
type Terrain = {
  covers: (lat: number, lon: number) => Promise<boolean> | boolean;
  horizon: (at: HorizonOptions) => Promise<Horizon>;
};
type TerrainModule = { openTerrain: (base: string) => Promise<Terrain> };
type BackgroundModule = { openTerrainInBackground?: (base: string) => Promise<Terrain> };

/** The shared drawing code (view.js in the terrain repository): settings, the scene and the view. */
export type ViewSettings = Record<string, unknown>;
export type TerrainCanvas = {
  setScene: (scene: unknown) => void;
  setSettings: (settings: ViewSettings) => void;
  setCamera: (camera: { yaw: number; pitch: number; fieldDegrees: number }) => void;
  draw: () => void;
};
export type ViewModule = {
  settingsFor: (preset: string, changes?: ViewSettings) => ViewSettings;
  horizonOptions: (settings: ViewSettings) => Partial<HorizonOptions>;
  buildScene: (horizon: Horizon, settings: ViewSettings) => unknown;
  createView: (
    canvas: HTMLCanvasElement,
    options: { settings: ViewSettings; camera: { yaw: number; pitch: number; fieldDegrees: number } },
  ) => TerrainCanvas;
};
/** The settings the look-around draws with: ground shaded by distance, water in blue, glaciers in white. */
export const VIEW_CHANGES = { sea: true, ice: true, antennaMetres: ANTENNA_METRES };

/** Open once and share; a failed attempt is forgotten so that the next call tries again. */
function once<T>(open: () => Promise<T>) {
  let opened: Promise<T> | null = null;
  return () => {
    if (!opened) {
      const attempt = open();
      attempt.catch(() => {
        if (opened === attempt) opened = null;
      });
      opened = attempt;
    }
    return opened;
  };
}
const load = <T>(file: string) => import(/* @vite-ignore */ `${TERRAIN_BASE}${file}`) as Promise<T>;

/**
 * The terrain, worked out in a web worker beside the page (background.js), so the page stays smooth
 * while a horizon is worked out. Where that cannot be had, the same functions on the page.
 */
const openTerrain = once(async (): Promise<Terrain> => {
  try {
    const background = await load<BackgroundModule>('background.js');
    if (background.openTerrainInBackground) return await background.openTerrainInBackground(TERRAIN_BASE);
  } catch {
    /* an older or partial copy of the terrain: the page will do */
  }
  return (await load<TerrainModule>('horizon.js')).openTerrain(TERRAIN_BASE);
});

/** The drawing code, or null when it cannot be had: then the look-around draws the plain skyline. */
export const loadView = once(() =>
  load<ViewModule>('view.js')
    .then((m) => (typeof m.createView === 'function' && typeof m.buildScene === 'function' ? m : null))
    .catch(() => null),
);

const cache = new Map<string, Promise<Horizon>>();

/** A quick box around Iceland: whether to offer the check at all. Nothing is loaded for this. */
export const inIceland = (s: Station) => s.lat > 63.2 && s.lat < 66.7 && s.lon > -24.8 && s.lon < -13.2;

/** A station given only as a grid square is the square's centre, which is too vague for terrain. */
export const exactSpot = (s: Station) => !s.locator || s.exact === true;

/**
 * The horizon around a station. Loads the terrain code and the few tiles it needs on first use.
 * With the drawing code at hand it also works out how far off the ground is, and which ground is
 * water or glacier, so that Look around can open at once without a second calculation.
 */
export function loadHorizon(station: Station): Promise<Horizon> {
  const key = `${station.lat.toFixed(5)},${station.lon.toFixed(5)}`;
  if (!cache.has(key)) {
    const pending = (async () => {
      const [terrain, view] = await Promise.all([openTerrain(), loadView()]);
      if (!(await terrain.covers(station.lat, station.lon)))
        throw new Error('No terrain data for this spot.');
      // closeDetail: the ground under the station and the closest 500 m from the 10 m data, counted
      // from 10 m out. Without it the nearest 100 m is left out, and on a hilltop or slope the
      // hillside beside the station, which is the real horizon there, goes missing.
      return terrain.horizon({
        ...(view ? view.horizonOptions(view.settingsFor('standard', VIEW_CHANGES)) : {}),
        lat: station.lat,
        lon: station.lon,
        antennaMetres: ANTENNA_METRES,
        closeDetail: true,
      });
    })();
    pending.catch(() => cache.delete(key));
    cache.set(key, pending);
  }
  return cache.get(key)!;
}

/** The horizon's angle on any bearing, blended between the two nearest directions. */
export function horizonAngle(h: Horizon, bearing: number): number {
  const n = h.angles.length,
    f = (((bearing % 360) + 360) % 360) / h.stepDegrees,
    i = Math.floor(f) % n,
    t = f - Math.floor(f);
  return h.angles[i] * (1 - t) + h.angles[(i + 1) % n] * t;
}

export type TerrainView = {
  verdict: 'clear' | 'partly' | 'blocked';
  clears: number | null; // first moment the satellite is above the terrain
  behind: number | null; // last such moment
  visibleSeconds: number;
  totalSeconds: number;
};
// A few seconds lost at the very edge of a pass is not worth calling "blocked".
const CLEAR_WITHIN_SECONDS = 5;

/** What the terrain does to a pass, from positions sampled once a second. */
export function terrainView(samples: { time: number; az: number; el: number }[], h: Horizon): TerrainView {
  const visible = samples.map((s) => s.el > horizonAngle(h, s.az));
  const first = visible.indexOf(true),
    last = visible.lastIndexOf(true),
    seen = visible.filter(Boolean).length;
  return {
    verdict: seen === 0 ? 'blocked' : samples.length - seen <= CLEAR_WITHIN_SECONDS ? 'clear' : 'partly',
    clears: first < 0 ? null : samples[first].time,
    behind: last < 0 ? null : samples[last].time,
    visibleSeconds: seen,
    totalSeconds: samples.length,
  };
}
