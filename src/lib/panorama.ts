import { horizonAngle, type Horizon } from './terrain';

// The look-around view: the sky as seen from the station, turned towards `yaw` (true bearing)
// and tilted up by `pitch`, both in degrees. A stereographic projection keeps shapes natural
// even well away from the centre, so a wide view does not look stretched.
export type Camera = { yaw: number; pitch: number; field?: number }; // field: degrees across, FIELD unless zoomed
export type Frame = { width: number; height: number; scale: number };
/** How wide the view is unzoomed, and how far it zooms in and out, in degrees across. */
export const FIELD = 110,
  MIN_FIELD = 20,
  MAX_FIELD = 140;
/** How far the view tilts up, and down (from a hilltop much of what there is to see is below level). */
export const MAX_PITCH = 75,
  MIN_PITCH = -30;
const RAD = Math.PI / 180;
/** Directions further than about 154 degrees from the view centre are far off screen and dropped. */
const BEHIND = -0.9;

/** A frame whose width shows `fieldDegrees` of sky. */
export const frame = (width: number, height: number, fieldDegrees = 110): Frame => ({
  width,
  height,
  scale: width / 2 / (2 * Math.tan((fieldDegrees / 4) * RAD)),
});

const turn = (degrees: number) => ((degrees % 360) + 360) % 360;
export const fieldWithin = (field: number) => Math.max(MIN_FIELD, Math.min(MAX_FIELD, field));
export const pitchWithin = (pitch: number) => Math.max(MIN_PITCH, Math.min(MAX_PITCH, pitch));

/** Where a direction lands in the frame, or null when it is behind the viewer. */
export function project(camera: Camera, f: Frame, az: number, el: number): [number, number] | null {
  const d = (az - camera.yaw) * RAD,
    e = el * RAD,
    p = camera.pitch * RAD;
  const x = Math.cos(e) * Math.sin(d),
    up = Math.sin(e),
    ahead = Math.cos(e) * Math.cos(d);
  const y = up * Math.cos(p) - ahead * Math.sin(p),
    z = up * Math.sin(p) + ahead * Math.cos(p);
  if (z < BEHIND) return null;
  const k = (2 * f.scale) / (1 + z);
  return [f.width / 2 + x * k, f.height / 2 - y * k];
}

const pt = (p: [number, number]) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;

/** SVG path through a list of directions, lifted wherever a point is behind the viewer. */
export function line(camera: Camera, f: Frame, points: { az: number; el: number }[]): string {
  let d = '',
    pen = false;
  for (const p of points) {
    const at = project(camera, f, p.az, p.el);
    if (at) d += `${pen ? 'L' : 'M'}${pt(at)}`;
    pen = !!at;
  }
  return d;
}

/** SVG path of the ground: everything below the terrain's skyline, all the way round. */
export function ground(camera: Camera, f: Frame, horizon: Horizon): string {
  // Built from small four-cornered pieces, so that a piece partly behind the viewer can simply be
  // left out: such pieces are always far off screen. One fine row follows the skyline; coarser
  // rows fill in below it, overlapping slightly so no gap shows.
  let d = '';
  const piece = (az: number, width: number, top: (az: number) => number, bottom: number) => {
    const corners = [
      project(camera, f, az, top(az)),
      project(camera, f, az + width, top(az + width)),
      project(camera, f, az + width, bottom),
      project(camera, f, az, bottom),
    ];
    if (corners.every(Boolean)) d += 'M' + corners.map((c) => pt(c!)).join('L') + 'Z';
  };
  const skyline = (az: number) => Math.max(-8, horizonAngle(horizon, az));
  for (let step = -180; step < 180; step++) piece(camera.yaw + step, 1, skyline, -10);
  for (const [top, bottom] of [
    [-9, -25],
    [-24, -45],
    [-44, -70],
    [-69, -89],
  ])
    for (let step = -180; step < 180; step += 5) piece(camera.yaw + step, 5, () => top, bottom);
  return d;
}

/** A pass track cut into runs above the terrain (visible) and behind it (hidden). */
export function trackRuns(
  camera: Camera,
  f: Frame,
  track: { az: number; el: number }[],
  horizon: Horizon,
): { hidden: boolean; d: string }[] {
  const runs: { hidden: boolean; points: { az: number; el: number }[] }[] = [];
  track.forEach((p, i) => {
    const hidden = p.el <= horizonAngle(horizon, p.az),
      last = runs[runs.length - 1];
    if (!last || last.hidden !== hidden) runs.push({ hidden, points: i ? [track[i - 1], p] : [p] });
    else last.points.push(p);
  });
  return runs.map((r) => ({ hidden: r.hidden, d: line(camera, f, r.points) })).filter((r) => r.d);
}

/** The direction at a point of the frame: the reverse of project(). */
export function directionAt(camera: Camera, f: Frame, px: number, py: number): { az: number; el: number } {
  const X = (px - f.width / 2) / (2 * f.scale),
    Y = (f.height / 2 - py) / (2 * f.scale),
    r2 = X * X + Y * Y;
  const x = (2 * X) / (1 + r2),
    y = (2 * Y) / (1 + r2),
    z = (1 - r2) / (1 + r2),
    p = camera.pitch * RAD;
  const up = y * Math.cos(p) + z * Math.sin(p),
    ahead = -y * Math.sin(p) + z * Math.cos(p);
  return {
    az: turn(camera.yaw + Math.atan2(x, ahead) / RAD),
    el: Math.asin(Math.max(-1, Math.min(1, up))) / RAD,
  };
}

/**
 * The camera zoomed to `field` degrees across in a frame `width` × `height`, turned so that the
 * direction `target` lands on the point (px, py): under the fingers of a pinch, or the mouse.
 */
export function zoomedTo(
  camera: Camera,
  width: number,
  height: number,
  field: number,
  target: { az: number; el: number },
  px: number,
  py: number,
): Camera {
  let next = { ...camera, field: fieldWithin(field) };
  const f = frame(width, height, next.field),
    perPixel = 1 / f.scale / RAD;
  for (let i = 0; i < 4; i++) {
    // a few small corrections: near enough to exact after two
    const p = project(next, f, target.az, target.el);
    if (!p) break;
    next = {
      ...next,
      yaw: turn(next.yaw + (p[0] - px) * perPixel),
      pitch: pitchWithin(next.pitch - (p[1] - py) * perPixel),
    };
  }
  return next;
}
