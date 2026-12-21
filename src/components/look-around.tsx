import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { X } from 'lucide-react';
import { useModalFocus } from '../hooks/use-modal-focus';
import { compass, type Pass, type Station } from '../lib/orbit';
import {
  FIELD,
  directionAt,
  frame,
  ground,
  line,
  pitchWithin,
  project,
  trackRuns,
  zoomedTo,
  type Camera,
} from '../lib/panorama';
import { moonPosition, sunPosition } from '../lib/sky';
import {
  ANTENNA_METRES,
  VIEW_CHANGES,
  horizonAngle,
  loadMesh,
  loadView,
  nearestGround,
  type Horizon,
  type MeshCanvas,
  type MeshMode,
  type TerrainCanvas,
} from '../lib/terrain';
import type { Clock } from '../lib/time';

const WIDTH = 400,
  HEIGHT = 300;
const turn = (degrees: number) => ((degrees % 360) + 360) % 360;
const ring = (el: number) => Array.from({ length: 121 }, (_, i) => ({ az: i * 3, el }));
const DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const fieldOf = (camera: Camera) => camera.field ?? FIELD;
const LOOK_STYLE_KEY = 'tf5nn-look-style';
const LOOK_STYLES: { id: MeshMode; label: string }[] = [
  { id: 'shaded', label: 'Shaded 3D' },
  { id: 'sat', label: 'Satellite' },
  { id: 'osm', label: 'OSM' },
];
const CREDITS: Record<MeshMode, string> = {
  shaded: '3D hillshaded terrain (ArcticDEM / IS 50V water)',
  sat: 'Satellite: EOxCloudless (Sentinel-2, CC BY-NC-SA 4.0)',
  osm: 'Map overlay: © OpenStreetMap contributors',
};

function readSavedLookStyle(): MeshMode {
  try {
    const saved = localStorage.getItem(LOOK_STYLE_KEY);
    if (saved === 'shaded' || saved === 'sat' || saved === 'osm') return saved;
  } catch {
    /* private browsing */
  }
  return 'shaded';
}

const isDarkTheme = () => document.documentElement.dataset.theme === 'dark';

/** The terrain's colours, from the stylesheet (--look-near and so on), so that they follow the theme. */
function paletteFrom(element: Element) {
  const style = getComputedStyle(element),
    read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  return {
    near: read('--look-near', '#3b4732'),
    far: read('--look-far', '#a9b9c6'),
    sea: read('--look-sea', '#35566f'),
    ice: read('--look-ice', '#f2f5f7'),
    line: read('--look-line', '#1d2419'),
    ground: read('--ground', '#b9c4b3'),
  };
}

/** "Looking SSW · 202° · 12° up · 3×": which way the view faces, and how far it is zoomed in, if at all. */
export function facingWords(camera: Camera) {
  const pitch = Math.round(camera.pitch),
    zoom = Math.round((FIELD / fieldOf(camera)) * 10) / 10;
  return {
    direction: compass(camera.yaw),
    rest: ` · ${Math.round(camera.yaw) % 360}° · ${Math.abs(pitch)}° ${pitch < 0 ? 'down' : 'up'}${zoom === 1 ? '' : ` · ${zoom}×`}`,
  };
}

// The optional look-around view: the terrain as seen from the station, shaded by distance with
// water and glaciers in their own colours, with the pass drawn across it, the sun and the moon, and
// direction and elevation marks. Dragging turns the view; pinching (or Ctrl and the wheel) zooms.
// Three layers, one over the other: the sky (svg), the terrain (a canvas drawn by the terrain
// repository's view.js), and the pass and marks (svg). Without view.js the terrain is one flat shape.
export default function LookAround({
  pass,
  station,
  horizon,
  live,
  now,
  clock,
  onClose,
}: {
  pass: Pass;
  station: Station;
  horizon: Horizon;
  live: { az: number; el: number } | null; // the satellite right now, during the pass
  now: number;
  clock: Clock;
  onClose: () => void;
}) {
  const modalRef = useRef<HTMLElement>(null);
  useModalFocus(modalRef, true, onClose, []);
  const [camera, setCamera] = useState<Camera>(() => ({
    yaw: turn(live ? live.az : pass.aos.az),
    pitch: 20,
    field: FIELD,
  }));
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const view = frame(WIDTH, HEIGHT, fieldOf(camera));
  const viewRef = useRef<HTMLDivElement>(null);
  const meshCanvasRef = useRef<HTMLCanvasElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const meshRef = useRef<MeshCanvas | null>(null);
  const terrainRef = useRef<TerrainCanvas | null>(null);
  const [renderer, setRenderer] = useState<'flat' | 'classic' | 'mesh'>('flat');
  const [mode, setMode] = useState<MeshMode>(() => readSavedLookStyle());
  const modeRef = useRef<MeshMode>(mode);
  modeRef.current = mode;
  const [tileStatus, setTileStatus] = useState<{ mode: string; loaded: number; total: number } | null>(null);

  // Draw the terrain: 3D polar mesh (Shaded 3D / Satellite / OSM) from TF5NN/terrain when available,
  // with view.js classic bands immediately while the mesh builds or when mesh() is unavailable.
  useEffect(() => {
    const classicCanvas = canvasRef.current;
    const meshCanvas = meshCanvasRef.current;
    if (!classicCanvas || !meshCanvas) return;
    let gone = false;

    const startClassic = (m: Awaited<ReturnType<typeof loadView>>) => {
      if (gone || !m || !horizon.depth || terrainRef.current || meshRef.current) return;
      try {
        const settings = { ...m.settingsFor('standard', VIEW_CHANGES), palette: paletteFrom(classicCanvas) },
          c = cameraRef.current;
        const terrain = m.createView(classicCanvas, {
          settings,
          camera: { yaw: c.yaw, pitch: c.pitch, fieldDegrees: fieldOf(c) },
        });
        terrain.setScene(m.buildScene(horizon, settings));
        terrainRef.current = terrain;
        setRenderer('classic');
      } catch (error) {
        console.warn('Could not draw the shaded terrain; drawing the plain skyline instead', error);
      }
    };

    const viewPromise = loadView();
    const meshPromise = loadMesh(station);

    viewPromise.then((m) => {
      if (gone || !m) return;
      startClassic(m);
    });

    Promise.all([viewPromise, meshPromise]).then(([m, mesh]) => {
      if (gone || !m || !mesh || typeof m.createMeshView !== 'function') return;
      try {
        const c = cameraRef.current;
        const mv = m.createMeshView(meshCanvas, {
          mode: modeRef.current,
          palette: paletteFrom(meshCanvas),
          dark: isDarkTheme(),
          camera: { yaw: c.yaw, pitch: c.pitch, fieldDegrees: fieldOf(c) },
          onTileStatus: (info) => {
            if (!gone) setTileStatus(info);
          },
        });
        if (!mv) return;
        mv.setMesh(mesh);
        meshRef.current = mv;
        terrainRef.current = null;
        setRenderer('mesh');
      } catch (error) {
        console.warn('Could not start 3D terrain mesh renderer; keeping classic view', error);
      }
    });

    // The colours follow the light and dark theme.
    const themes = new MutationObserver(() => {
      const pal = paletteFrom(meshCanvas);
      terrainRef.current?.setSettings({ palette: pal });
      meshRef.current?.setTheme({ palette: pal, dark: isDarkTheme() });
    });
    themes.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      gone = true;
      themes.disconnect();
      meshRef.current?.destroy();
      meshRef.current = null;
      terrainRef.current = null;
      setRenderer('flat');
      setTileStatus(null);
      // Give the graphics memory back now rather than whenever the page gets round to it.
      for (const el of [meshCanvas, classicCanvas]) {
        (el.getContext('webgl') as WebGLRenderingContext | null)
          ?.getExtension('WEBGL_lose_context')
          ?.loseContext();
      }
    };
  }, [horizon, station]);

  // Apply style changes immediately to the active 3D mesh renderer.
  useEffect(() => {
    meshRef.current?.setMode(mode);
  }, [mode]);

  // The terrain is drawn in the same go as the marks, so the two never part while the view turns.
  useLayoutEffect(() => {
    const cam = { yaw: camera.yaw, pitch: camera.pitch, fieldDegrees: fieldOf(camera) };
    if (renderer === 'mesh' && meshRef.current) {
      meshRef.current.setCamera(cam);
      meshRef.current.draw();
    } else if (renderer === 'classic' && terrainRef.current) {
      terrainRef.current.setCamera(cam);
      terrainRef.current.draw();
    }
  }, [camera, renderer, mode]);

  const chooseMode = (next: MeshMode) => {
    setMode(next);
    try {
      localStorage.setItem(LOOK_STYLE_KEY, next);
    } catch {
      /* private browsing */
    }
  };
  const shaded = renderer !== 'flat';
  const creditText =
    renderer !== 'mesh'
      ? ''
      : tileStatus && tileStatus.mode === mode && tileStatus.loaded < tileStatus.total
        ? `Loading map tiles ${tileStatus.loaded}/${tileStatus.total}…`
        : CREDITS[mode];

  const move = (yaw: number, pitch: number) =>
    setCamera((c) => ({ ...c, yaw: turn(yaw), pitch: pitchWithin(pitch) }));
  /** A point on the page, in the picture's own units (400 × 300). */
  const inPicture = (x: number, y: number): [number, number] => {
    const r = viewRef.current!.getBoundingClientRect();
    return [((x - r.left) / r.width) * WIDTH, ((y - r.top) / r.height) * HEIGHT];
  };
  /** Zoom to `field`, keeping what is at the point (px, py) of the picture where it is. */
  const zoomAround = (field: number, px: number, py: number) =>
    setCamera((c) =>
      zoomedTo(c, WIDTH, HEIGHT, field, directionAt(c, frame(WIDTH, HEIGHT, fieldOf(c)), px, py), px, py),
    );

  // One finger turns the view, two zoom it. When fingers come and go the gesture starts again from
  // where things are, so nothing jumps. A pinch holds on to the direction between the fingers.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<
    | { kind: 'drag'; x: number; y: number; camera: Camera; perPixel: number }
    | { kind: 'pinch'; gap: number; field: number; target: { az: number; el: number } }
    | null
  >(null);
  const gap = ([a, b]: { x: number; y: number }[]) => Math.hypot(a.x - b.x, a.y - b.y);
  const middle = ([a, b]: { x: number; y: number }[]) => inPicture((a.x + b.x) / 2, (a.y + b.y) / 2);
  const startGesture = () => {
    const down = [...pointers.current.values()],
      c = cameraRef.current,
      f = frame(WIDTH, HEIGHT, fieldOf(c));
    if (down.length >= 2)
      gesture.current = {
        kind: 'pinch',
        gap: Math.max(1, gap(down)),
        field: fieldOf(c),
        target: directionAt(c, f, ...middle(down)),
      };
    else if (down.length === 1) {
      // Degrees turned per pixel dragged, so the scene follows the finger near the centre.
      const perPixel = (WIDTH / viewRef.current!.getBoundingClientRect().width / f.scale) * (180 / Math.PI);
      gesture.current = { kind: 'drag', x: down[0].x, y: down[0].y, camera: c, perPixel };
    } else gesture.current = null;
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    startGesture();
  };
  const moved = (e: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (g?.kind === 'pinch') {
      const fingers = [...pointers.current.values()],
        [px, py] = middle(fingers);
      setCamera((c) =>
        zoomedTo(c, WIDTH, HEIGHT, (g.field * g.gap) / Math.max(1, gap(fingers)), g.target, px, py),
      );
    } else if (g?.kind === 'drag')
      move(g.camera.yaw - (e.clientX - g.x) * g.perPixel, g.camera.pitch + (e.clientY - g.y) * g.perPixel);
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    startGesture();
  };
  // A laptop's trackpad pinch arrives as the wheel with Ctrl held, as does Ctrl and a mouse wheel.
  // The wheel alone still scrolls the dialog. React's own wheel handler cannot stop the page zooming.
  useEffect(() => {
    const element = viewRef.current!;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoomAround(fieldOf(cameraRef.current) * Math.exp(e.deltaY * 0.01), ...inPicture(e.clientX, e.clientY));
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, []);
  const key = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key],
      scale = ({ '+': 0.8, '=': 0.8, '-': 1.25, _: 1.25 } as Record<string, number>)[e.key];
    if (!step && !scale) return;
    e.preventDefault();
    const zoomed = fieldOf(camera) / FIELD;
    if (step) move(camera.yaw + step[0] * zoomed, camera.pitch + step[1] * zoomed);
    else {
      // Towards the skyline straight ahead, where there is something to see, or the middle.
      const sky = project(camera, view, camera.yaw, horizonAngle(horizon, camera.yaw));
      zoomAround(
        fieldOf(camera) * scale,
        WIDTH / 2,
        sky && sky[1] > 0 && sky[1] < HEIGHT ? sky[1] : HEIGHT / 2,
      );
    }
  };

  // During the pass the sun and moon are where they are now; before it, where they will be at its middle.
  const skyTime = live ? now : pass.peak.time;
  const { sun, moon } = useMemo(
    () => ({ sun: sunPosition(skyTime, station), moon: moonPosition(skyTime, station) }),
    [Math.round(skyTime / 10000), station],
  );
  const at = (az: number, el: number) => {
    const p = project(camera, view, az, el);
    return p && p[0] > -30 && p[0] < WIDTH + 30 && p[1] > -30 && p[1] < HEIGHT + 30 ? p : null;
  };
  const runs = trackRuns(camera, view, pass.track, horizon);
  const marks = [
    { p: at(pass.aos.az, pass.aos.el), label: `Rise ${clock.time(pass.aos.time)}`, hollow: false },
    { p: at(pass.los.az, pass.los.el), label: `Set ${clock.time(pass.los.time)}`, hollow: true },
  ];
  const peak = at(pass.peak.az, pass.peak.el),
    dot = live && live.el >= 0 ? at(live.az, live.el) : null,
    sunAt = sun.el > -1 ? at(sun.az, sun.el) : null,
    moonAt = moon.el > -1 ? at(moon.az, moon.el) : null,
    zenith = at(0, 90);
  // Bearing ticks every 15 degrees, or every 5 when zoomed in.
  const tickStep = fieldOf(camera) < 45 ? 5 : 15,
    facing = facingWords(camera);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        ref={modalRef}
        className="modal look-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="look-title"
        onClick={(e) => e.stopPropagation()}
      >
        <button className="modal-close icon-button" aria-label="Close look around" onClick={onClose}>
          <X size={18} />
        </button>
        <span className="eyebrow">LOOK AROUND</span>
        <div className="look-head">
          <h2 id="look-title">{pass.sat.name}</h2>
          {renderer === 'mesh' && (
            <div className="look-styles" role="group" aria-label="Terrain look">
              {LOOK_STYLES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-look-style={item.id}
                  aria-pressed={mode === item.id}
                  onClick={() => chooseMode(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <div
          ref={viewRef}
          className="look-view"
          role="img"
          tabIndex={0}
          aria-label={`View from your spot towards ${compass(camera.yaw)}, tilted ${Math.abs(Math.round(camera.pitch))} degrees ${camera.pitch < -0.5 ? 'down' : 'up'}. The pass rises in the ${compass(pass.aos.az)} and sets in the ${compass(pass.los.az)}. Drag or use the arrow keys to look around; pinch, or the plus and minus keys, to zoom.`}
          onPointerDown={down}
          onPointerMove={moved}
          onPointerUp={up}
          onPointerCancel={up}
          onKeyDown={key}
        >
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
            <rect width={WIDTH} height={HEIGHT} className="look-sky" />
            {[30, 60].map((el) => (
              <path key={el} d={line(camera, view, ring(el))} className="look-grid" strokeDasharray="3 4" />
            ))}
            {[0, 90, 180, 270].map((az) => (
              <path
                key={az}
                d={line(
                  camera,
                  view,
                  Array.from({ length: 31 }, (_, i) => ({ az, el: i * 3 })),
                )}
                className="look-grid"
              />
            ))}
            {[30, 60].map((el) => {
              const p = at(camera.yaw, el);
              return (
                p && (
                  <text key={el} x={p[0] + 4} y={p[1] - 3} className="look-degree">
                    {el}°
                  </text>
                )
              );
            })}
            {[0, 90, 180, 270].map((az) => {
              const p = at(az, 76);
              return (
                p && (
                  <text key={az} x={p[0] + 3} y={p[1]} className="look-degree">
                    {DIRECTIONS[az / 45]}
                  </text>
                )
              );
            })}
            {zenith && (
              <text x={zenith[0]} y={zenith[1] - 5} textAnchor="middle" className="look-degree">
                overhead
              </text>
            )}
            {sunAt && (
              <g>
                <circle cx={sunAt[0]} cy={sunAt[1]} r="7" className="look-sun" />
                <text x={sunAt[0]} y={sunAt[1] - 11} textAnchor="middle" className="look-body">
                  Sun
                </text>
              </g>
            )}
            {moonAt && (
              <g>
                <circle cx={moonAt[0]} cy={moonAt[1]} r="6" className="look-moon" />
                <text x={moonAt[0]} y={moonAt[1] - 10} textAnchor="middle" className="look-body">
                  Moon
                </text>
              </g>
            )}
            {!shaded && <path d={ground(camera, view, horizon)} className="look-ground" />}
          </svg>
          <canvas ref={meshCanvasRef} className="look-mesh" hidden={renderer !== 'mesh'} />
          <canvas ref={canvasRef} className="look-terrain" hidden={renderer !== 'classic'} />
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
            <path d={line(camera, view, ring(0))} className="look-level" />
            {Array.from({ length: 360 / tickStep }, (_, i) => i * tickStep).map((az) => {
              const a = at(az, 0),
                b = at(az, -1.5 * (fieldOf(camera) / FIELD)),
                label = at(az, -5 * (fieldOf(camera) / FIELD));
              return (
                a &&
                b && (
                  <g key={az}>
                    <path d={`M${a[0]},${a[1]}L${b[0]},${b[1]}`} className="look-tick" />
                    {label && (
                      <text
                        x={label[0]}
                        y={label[1] + 3}
                        textAnchor="middle"
                        className={az % 45 ? 'look-bearing' : 'look-cardinal'}
                      >
                        {az % 45 ? `${az}°` : DIRECTIONS[az / 45]}
                      </text>
                    )}
                  </g>
                )
              );
            })}
            {runs.map((r, i) => (
              <path
                key={i}
                d={r.d}
                fill="none"
                stroke="var(--green-bright)"
                strokeWidth={r.hidden ? 1.6 : 2.5}
                strokeDasharray={r.hidden ? '1 5' : undefined}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
            {marks.map(
              (m) =>
                m.p && (
                  <g key={m.label}>
                    <circle
                      cx={m.p[0]}
                      cy={m.p[1]}
                      r="4"
                      fill={m.hollow ? 'var(--sky)' : 'var(--green-bright)'}
                      stroke="var(--green-bright)"
                      strokeWidth="1.8"
                    />
                    <text
                      x={Math.max(26, Math.min(WIDTH - 26, m.p[0]))}
                      y={m.p[1] - 9}
                      textAnchor="middle"
                      className="look-mark"
                    >
                      {m.label}
                    </text>
                  </g>
                ),
            )}
            {peak && <circle cx={peak[0]} cy={peak[1]} r="3" fill="var(--green-bright)" />}
            {dot && (
              <>
                <circle cx={dot[0]} cy={dot[1]} r="9" fill="var(--green-bright)" opacity=".2" />
                <circle cx={dot[0]} cy={dot[1]} r="4.5" fill="var(--ink-deep)" />
              </>
            )}
          </svg>
        </div>
        <div className="look-meta">
          <p className="look-facing">
            Looking <strong>{facing.direction}</strong>
            {facing.rest}
            {live && (
              <>
                {' '}
                · satellite at <strong>{Math.round(live.az) % 360}°</strong> {compass(live.az)},{' '}
                <strong>{Math.max(0, live.el).toFixed(0)}°</strong> up
              </>
            )}
          </p>
          {creditText && <p className="look-credit">{creditText}</p>}
        </div>
        <p>
          Drag to look around, pinch to zoom. This is the terrain’s skyline from {ANTENNA_METRES} m above the
          ground at your spot{shaded ? ', shaded by distance, with water in blue and glaciers in white' : ''},
          with the pass drawn across it; the dotted part is behind terrain. Sun and moon are shown{' '}
          {live ? 'where they are now' : `where they will be at ${clock.time(pass.peak.time)}, mid-pass`}.
          Buildings, trees and ground closer than {nearestGround(horizon)} m are not included.
        </p>
      </section>
    </div>
  );
}
