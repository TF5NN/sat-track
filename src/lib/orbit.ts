import { twoline2satrec, propagate, gstime, eciToEcf, ecfToLookAngles } from 'satellite.js';
import type { SatRec } from 'satellite.js';
import { sunDirection } from './sky';
import { band, type Satellite } from './catalog';
// `locator` is the grid square shown for the station. Without `exact`, the position is that square's
// centre; with it (from "Use my location"), lat and lon are the device's own position.
export type Station = { lat: number; lon: number; height: number; locator?: string; exact?: boolean };
export type Element = { norad: number; name: string; line1: string; line2: string; epoch: number };
export type Point = { time: number; az: number; el: number; range: number; sun: boolean };
export type Pass = {
  key: string;
  sat: Satellite;
  element: Element;
  aos: Point;
  peak: Point;
  los: Point;
  track: Point[];
  windows: [number, number][];
  access: 'work' | 'listen' | 'other';
};
export const defaultStation: Station = { lat: 64.1466, lon: -21.9426, height: 30 };
const DEG = 180 / Math.PI,
  DAY = 86400000;
export function noradNumber(value: string): number {
  const id = value.trim();
  if (/^\d{1,5}$/.test(id)) return Number(id);
  // Space-Track Alpha-5: I and O are omitted from the letter sequence.
  if (/^[A-HJ-NP-Z]\d{4}$/.test(id))
    return (10 + 'ABCDEFGHJKLMNPQRSTUVWXYZ'.indexOf(id[0])) * 10000 + Number(id.slice(1));
  return NaN;
}
export function parseTLE(text: string): Element[] {
  const lines = text.split(/\r?\n/).map((l) => l.trimEnd());
  const result: Element[] = [];
  for (let i = 0; i < lines.length - 1; i++) {
    const a = lines[i],
      b = lines[i + 1];
    if (!a.startsWith('1 ') || !b.startsWith('2 ') || a.length < 69 || b.length < 69) continue;
    const id = noradNumber(a.slice(2, 7));
    if (id !== noradNumber(b.slice(2, 7))) continue;
    const check = (s: string) =>
      [...s.slice(0, 68)].reduce((v, c) => v + (c === '-' ? 1 : /\d/.test(c) ? Number(c) : 0), 0) % 10 ===
      Number(s[68]);
    if (!check(a) || !check(b)) continue;
    const yy = Number(a.slice(18, 20)),
      day = Number(a.slice(20, 32));
    const epoch = Date.UTC(yy < 57 ? 2000 + yy : 1900 + yy, 0, 1) + (day - 1) * DAY;
    if (!Number.isFinite(epoch) || !Number.isFinite(id)) continue;
    // The line above is a name only if it is not itself an element line (name-less 2-line files).
    const above = i > 0 ? lines[i - 1] : '',
      name = /^[12] /.test(above) && above.length >= 69 ? '' : above.replace(/^0 /, '').trim();
    result.push({ norad: id, name, line1: a, line2: b, epoch });
    i++;
  }
  return result;
}
export function pointAt(rec: SatRec, time: number, station: Station): Point | null {
  const date = new Date(time),
    pv = propagate(rec, date);
  if (!pv || !pv.position || typeof pv.position === 'boolean') return null;
  const p = pv.position,
    ecf = eciToEcf(p, gstime(date));
  const look = ecfToLookAngles(
    { latitude: station.lat / DEG, longitude: station.lon / DEG, height: station.height / 1000 },
    ecf,
  );
  // Low-precision solar vector (Meeus / Astronomical Almanac), equatorial frame.
  const sun = sunDirection(date);
  const mag = 1,
    r = Math.hypot(p.x, p.y, p.z);
  const dot = -(p.x * sun[0] + p.y * sun[1] + p.z * sun[2]) / (r * mag);
  const separation = Math.acos(Math.max(-1, Math.min(1, dot)));
  const lit = separation > Math.asin(Math.min(1, 6378.137 / r)) + 0.00466;
  return { time, az: look.azimuth * DEG, el: look.elevation * DEG, range: look.rangeSat, sun: lit };
}
export function doppler(rec: SatRec, time: number, station: Station, up: number | null, down: number) {
  const p = pointAt(rec, time - 500, station),
    n = pointAt(rec, time + 500, station);
  const rate = p && n ? n.range - p.range : 0; // km/s, positive receding; includes rotating observer
  return { rx: down * (1 - rate / 299792.458), tx: up === null ? null : up * (1 + rate / 299792.458), rate };
}
export type TuningStep = { time: number; rx: number; tx: number | null };
// Radio settings for a pass: the fewest retunes, on a `stepKHz` grid around the nominal
// frequencies, that keep the radio within `toleranceKHz` of the Doppler-shifted signal.
// Low passes and 2 m links drift less, so they get fewer settings (often just one).
export function tuningSteps(
  rec: SatRec,
  station: Station,
  up: number | null,
  down: number,
  start: number,
  end: number,
  stepKHz = 5,
  toleranceKHz = 3.5,
): TuningStep[] {
  const count = Math.max(1, Math.ceil((end - start) / 1000));
  const samples = Array.from({ length: count + 1 }, (_, i) => {
    const time = start + ((end - start) * i) / count,
      d = doppler(rec, time, station, up, down);
    return { time, rx: (d.rx - down) * 1000, tx: d.tx === null || up === null ? null : (d.tx - up) * 1000 };
  });
  // Stay on a channel while it is within tolerance; then jump as far ahead of the drift as tolerance allows.
  const channel = (offset: number, previous: number | null, falling: boolean) =>
    previous !== null && Math.abs(offset - previous) <= toleranceKHz + 1e-9
      ? previous
      : (falling
          ? Math.ceil((offset - toleranceKHz) / stepKHz)
          : Math.floor((offset + toleranceKHz) / stepKHz)) * stepKHz;
  const first = samples[0],
    last = samples[count],
    mhz = (nominal: number, offset: number) => Math.round(nominal * 1000 + offset) / 1000;
  const steps: TuningStep[] = [];
  let rx: number | null = null,
    tx: number | null = null;
  for (const s of samples) {
    const nextRx: number = channel(s.rx, rx, last.rx <= first.rx);
    const nextTx: number | null = s.tx === null ? null : channel(s.tx, tx, last.tx! <= first.tx!);
    if (nextRx !== rx || nextTx !== tx)
      steps.push({
        time: s.time,
        rx: mhz(down, nextRx),
        tx: nextTx === null || up === null ? null : mhz(up, nextTx),
      });
    rx = nextRx;
    tx = nextTx;
  }
  return steps;
}
export function usableAt(sat: Satellite, time: number, sun: boolean): boolean {
  if (sat.daylight && !sun) return false;
  if (sat.event && (time < Date.parse(sat.event.start) || time >= Date.parse(sat.event.end))) return false;
  if (sat.slots && !sat.slots.some((s) => time >= Date.parse(s.start) && time < Date.parse(s.end)))
    return false;
  if (sat.blackout && time >= Date.parse(sat.blackout.start) && time < Date.parse(sat.blackout.end))
    return false;
  return true;
}
export function predict(
  elements: Element[],
  sats: Satellite[],
  station: Station,
  start: number,
  hours: number,
): { passes: Pass[]; unavailable: number[] } {
  const passes: Pass[] = [],
    unavailable: number[] = [],
    end = start + hours * 3600000;
  const unique = [...new Set(sats.map((s) => s.norad))];
  for (const id of unique) {
    const e = elements.find((t) => t.norad === id);
    if (!e || start - e.epoch > 7 * DAY || e.epoch - start > DAY) {
      unavailable.push(id);
      continue;
    }
    const rec = twoline2satrec(e.line1, e.line2),
      at = (t: number) => pointAt(rec, t, station);
    const crossing = (left: number, right: number, rising: boolean) => {
      for (let j = 0; j < 16 && right - left > 100; j++) {
        const m = (left + right) / 2,
          p = at(m);
        if (!p) break;
        if (p.el >= 0 === rising) right = m;
        else left = m;
      }
      return at((left + right) / 2)!;
    };
    let previous = at(start - 1800000),
      aos: Point | null = null;
    for (let time = start - 1770000; time <= end + 1800000; time += 30000) {
      const p = at(time);
      if (!p || !previous) {
        previous = p;
        continue;
      }
      if (previous.el < 0 && p.el >= 0) aos = crossing(previous.time, time, true);
      if (previous.el >= 0 && p.el < 0 && aos) {
        const los = crossing(previous.time, time, false);
        if (los.time > start && aos.time < end && aos.time - e.epoch <= 7 * DAY) {
          let left = aos.time,
            right = los.time;
          for (let j = 0; j < 24; j++) {
            const a = left + (right - left) / 3,
              b = right - (right - left) / 3;
            if ((at(a)?.el ?? -90) < (at(b)?.el ?? -90)) left = a;
            else right = b;
          }
          const peak = at((left + right) / 2)!;
          const track = Array.from({ length: 61 }, (_, i) =>
            at(aos!.time + ((los.time - aos!.time) * i) / 60)!,
          );
          for (const sat of sats.filter((s) => s.norad === id)) {
            const windows: [number, number][] = [];
            let w: number | null = null;
            for (let t = aos.time; t < los.time + 5000; t += 5000) {
              const tt = Math.min(t, los.time),
                sp = at(tt);
              const yes = tt < los.time && !!sp && usableAt(sat, tt, sp.sun);
              if (yes && w === null) w = tt;
              if (!yes && w !== null) {
                windows.push([w, tt]);
                w = null;
              }
            }
            // Fixed scheduled event boundaries are exact; eclipse transitions are within 5 s.
            // A window inside a slotted event is held to the slot it falls in.
            const limited = windows.map(([a, b]): [number, number] => {
              const bounds =
                sat.slots?.find((s) => Date.parse(s.start) < b && Date.parse(s.end) > a) ?? sat.event;
              return bounds
                ? [Math.max(a, Date.parse(bounds.start)), Math.min(b, Date.parse(bounds.end))]
                : [a, b];
            });
            if (!limited.length && (sat.event || sat.blackout || sat.daylight)) continue;
            passes.push({
              key: `${sat.id}-${Math.round(aos.time / 60000)}`,
              sat,
              element: e,
              aos,
              los,
              peak,
              track,
              windows: limited,
              access:
                sat.access === 'other'
                  ? 'other'
                  : sat.access === 'work' && limited.length
                    ? 'work'
                    : 'listen',
            });
          }
        }
        aos = null;
      }
      previous = p;
    }
  }
  return {
    passes: passes.sort((a, b) => a.aos.time - b.aos.time || a.sat.name.localeCompare(b.sat.name)),
    unavailable,
  };
}
export type Filters = {
  status: string;
  satellite: string;
  uplink: string;
  downlink: string;
  mode: string;
  elevation: number;
};
// Defaults: every service this station can work (FM voice and APRS), any pass from 5°.
// Receive-only services stay one tap away under All / Listen.
export const defaultFilters: Filters = {
  status: 'work',
  satellite: 'all',
  uplink: 'all',
  downlink: 'all',
  mode: 'all',
  elevation: 5,
};
export function filterPasses(passes: Pass[], f: Filters, now: number) {
  return passes.filter(
    (p) =>
      p.los.time > now &&
      (f.status === 'all' || p.access === f.status) &&
      (f.satellite === 'all' || p.sat.id === f.satellite) &&
      (f.uplink === 'all' || band(p.sat.up) === f.uplink) &&
      (f.downlink === 'all' || band(p.sat.down) === f.downlink) &&
      (f.mode === 'all' || p.sat.mode === f.mode) &&
      p.peak.el >= f.elevation,
  );
}
export const compass = (az: number) =>
  ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][
    Math.round(az / 22.5) % 16
  ];
export function grid(s: Station) {
  const a = Math.min(360 - 1e-9, Math.max(0, s.lon + 180)),
    b = Math.min(180 - 1e-9, Math.max(0, s.lat + 90));
  return (
    String.fromCharCode(65 + Math.floor(a / 20), 65 + Math.floor(b / 10)) +
    Math.floor((a % 20) / 2) +
    Math.floor(b % 10) +
    String.fromCharCode(97 + Math.floor((a % 2) * 12), 97 + Math.floor((b % 1) * 24))
  );
}
