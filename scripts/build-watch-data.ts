import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { catalog, uncertain, type Satellite } from '../src/lib/catalog.ts';
import { extraCatalog } from '../src/lib/extras.ts';
import { parseTLE, type Element } from '../src/lib/orbit.ts';
import type { OrbitBundle } from '../src/lib/orbital-data.ts';

export const WATCH_MODES: readonly Satellite['mode'][] = [
  'FM voice',
  'APRS',
  'SSTV',
  'Linear SSB/CW',
  'Digipeater',
  'Digital',
  'Telemetry',
  'SSDV',
];
export const WATCH_ACCESS: readonly Satellite['access'][] = ['work', 'listen', 'other'];

export type WatchOrbit = [number, number, number, number, number, number, number, number, number];
export type WatchFreq = number | [number, number] | null;
export type WatchRule = [string, ...number[]];
export type WatchService = [
  string,
  number,
  string,
  number,
  number,
  WatchFreq,
  WatchFreq,
  string,
  number,
  number,
  number,
  ...(WatchRule[] | null | string)[],
];

export type WatchData = {
  v: 1;
  t: number;
  at: number;
  o: WatchOrbit[];
  s: WatchService[];
};

function parseTleExp(field: string): number {
  const s = field.trim();
  if (!s || /^0+([+-]0)?$/.test(s)) return 0;
  const m = s.match(/^([+-]?)(\d+)([+-]\d+)$/);
  if (!m) return 0;
  return Number(`${m[1]}0.${m[2]}e${m[3]}`);
}

function compactOrbit(e: Element): WatchOrbit {
  const l1 = e.line1,
    l2 = e.line2;
  return [
    e.norad,
    Math.round(e.epoch / 100) / 10,
    Number(l2.slice(8, 16).trim()),
    Number(l2.slice(17, 25).trim()),
    Number('0.' + l2.slice(26, 33).trim()),
    Number(l2.slice(34, 42).trim()),
    Number(l2.slice(43, 51).trim()),
    Number(l2.slice(52, 63).trim()),
    parseTleExp(l1.slice(53, 61)),
  ];
}

function compactTone(tone: string): string {
  if (!tone || tone === 'None' || tone.startsWith('None')) return '';
  return tone.replace(/\s*Hz$/i, '').trim();
}

function compactFreq(low: number | null, high?: number): WatchFreq {
  if (low === null) return null;
  return high !== undefined && high !== low ? [low, high] : low;
}

/** Build the compact watch.json payload for Garmin Connect IQ from the published orbit bundle. */
export function buildWatchData(bundle: OrbitBundle, sats: Satellite[] = catalog): WatchData {
  const elements = parseTLE(bundle.text);
  const allSats = [...sats, ...extraCatalog(bundle.extras ?? null)];
  const usedNorads = new Set(allSats.map((s) => s.norad));
  const orbitList = elements.filter((e) => usedNorads.has(e.norad)).sort((a, b) => a.norad - b.norad);
  const noradToIdx = new Map(orbitList.map((e, i) => [e.norad, i]));
  const reports = bundle.activity?.reports ?? {};

  const services: WatchService[] = [];
  for (const sat of allSats) {
    const oi = noradToIdx.get(sat.norad);
    if (oi === undefined) continue;
    const modeIdx = WATCH_MODES.indexOf(sat.mode);
    const accIdx = WATCH_ACCESS.indexOf(sat.access);
    if (modeIdx < 0 || accIdx < 0) continue;

    let flags = 0;
    if (sat.daylight) flags |= 1;
    if (uncertain(sat)) flags |= 2;
    if (sat.inverting) flags |= 4;
    if (sat.id.startsWith('tevel')) flags |= 8;

    const rep = sat.amsat ? reports[sat.amsat] : undefined;
    const rules: WatchRule[] = [];
    if (sat.slots?.length) {
      rules.push([
        's',
        ...sat.slots.flatMap((w) => [
          Math.round(Date.parse(w.start) / 1000),
          Math.round(Date.parse(w.end) / 1000),
        ]),
      ]);
    } else if (sat.event) {
      rules.push([
        'e',
        Math.round(Date.parse(sat.event.start) / 1000),
        Math.round(Date.parse(sat.event.end) / 1000),
      ]);
    }
    if (sat.blackout) {
      rules.push([
        'b',
        Math.round(Date.parse(sat.blackout.start) / 1000),
        Math.round(Date.parse(sat.blackout.end) / 1000),
      ]);
    }

    const row: WatchService = [
      sat.id,
      oi,
      sat.name,
      modeIdx,
      accIdx,
      compactFreq(sat.down, sat.downHigh),
      compactFreq(sat.up, sat.upHigh),
      compactTone(sat.tone),
      flags,
      rep ? rep.heard : 0,
      rep ? rep.total : 0,
    ];
    if (rules.length || sat.tag) {
      row.push(rules.length ? rules : null);
      if (sat.tag) row.push(sat.tag);
    }
    services.push(row);
  }

  return {
    v: 1,
    t: Math.round(Date.parse(bundle.fetchedAt) / 1000),
    at: bundle.activity?.fetchedAt ? Math.round(Date.parse(bundle.activity.fetchedAt) / 1000) : 0,
    o: orbitList.map(compactOrbit),
    s: services,
  };
}

export async function writeWatchData(
  options: { inputPath?: URL; outputPath?: URL } = {},
): Promise<{ data: WatchData; bytes: number }> {
  const inputPath = options.inputPath ?? new URL('../public/data/orbits.json', import.meta.url);
  const outputPath = options.outputPath ?? new URL('../dist/data/watch.json', import.meta.url);
  const bundle = JSON.parse(await readFile(inputPath, 'utf8')) as OrbitBundle;
  const data = buildWatchData(bundle);
  const text = JSON.stringify(data) + '\n';
  await mkdir(dirname(outputPath.pathname), { recursive: true });
  await writeFile(outputPath, text);
  return { data, bytes: Buffer.byteLength(text) };
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file:').href) {
  writeWatchData()
    .then(({ data, bytes }) => {
      console.log(`Watch data: ${data.s.length} services on ${data.o.length} orbits (${bytes} bytes).`);
    })
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    });
}
