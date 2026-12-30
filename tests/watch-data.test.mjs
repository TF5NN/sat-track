import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildWatchData, WATCH_ACCESS, WATCH_MODES } from '../scripts/build-watch-data.ts';
import { catalog } from '../src/lib/catalog.ts';
import { extraCatalog } from '../src/lib/extras.ts';

const bundle = JSON.parse(readFileSync(new URL('../public/data/orbits.json', import.meta.url), 'utf8'));

test('watch.json stays compact and covers every catalogued service with a valid orbit', () => {
  const data = buildWatchData(bundle);
  assert.equal(data.v, 1);
  assert.equal(data.t, Math.round(Date.parse(bundle.fetchedAt) / 1000));
  assert(data.o.length >= 40, 'expected orbits for the catalogue');
  assert(data.s.length >= 50, 'expected services for the catalogue');

  const bytes = Buffer.byteLength(JSON.stringify(data));
  assert(bytes < 16384, `watch.json should stay small for Garmin Connect IQ (got ${bytes} bytes)`);

  for (const row of data.o) {
    assert.equal(row.length, 9);
    assert(row[0] > 0, 'NORAD ID');
    assert(row[2] >= 0 && row[2] <= 180, 'inclination in degrees');
    assert(row[4] >= 0 && row[4] < 1, 'eccentricity');
    assert(row[7] > 10 && row[7] < 18, 'LEO mean motion');
  }

  for (const svc of data.s) {
    const [id, oi, name, modeIdx, accIdx, down, , , flags, heard, total] = svc;
    assert(typeof id === 'string' && id.length > 0);
    assert(oi >= 0 && oi < data.o.length, `orbit index out of range for ${id}`);
    assert(typeof name === 'string' && name.length > 0);
    assert(modeIdx >= 0 && modeIdx < WATCH_MODES.length);
    assert(accIdx >= 0 && accIdx < WATCH_ACCESS.length);
    assert(typeof down === 'number' || Array.isArray(down), `downlink missing for ${id}`);
    assert(Number.isInteger(flags) && flags >= 0);
    assert(Number.isInteger(heard) && heard >= 0);
    assert(Number.isInteger(total) && total >= heard);
  }
});

test('watch.json preserves ISS services, TEVEL flags, extra tags and activity counts', () => {
  const data = buildWatchData(bundle);
  const issOrbit = data.o.findIndex((o) => o[0] === 25544);
  assert(issOrbit >= 0, 'ISS orbit is present');

  const issSvcs = data.s.filter((s) => s[1] === issOrbit);
  assert(
    issSvcs.some((s) => s[0] === 'iss-fm' && s[2] === 'ISS' && s[3] === WATCH_MODES.indexOf('FM voice')),
    'ISS FM service present',
  );
  assert(
    issSvcs.some((s) => s[0] === 'iss-aprs' && s[2] === 'ISS' && s[3] === WATCH_MODES.indexOf('APRS')),
    'ISS APRS service present',
  );

  const tevels = data.s.filter((s) => (s[8] & 8) !== 0);
  assert.equal(tevels.length, 9, 'all nine TEVEL2 satellites carry the TEVEL flag');

  const allSats = new Map([...catalog, ...extraCatalog(bundle.extras ?? null)].map((s) => [s.id, s]));
  for (const svc of data.s) {
    const sat = allSats.get(svc[0]);
    assert(sat, `service ${svc[0]} matches catalogue`);
    const rep = sat.amsat ? bundle.activity?.reports?.[sat.amsat] : undefined;
    assert.equal(svc[9], rep ? rep.heard : 0);
    assert.equal(svc[10], rep ? rep.total : 0);
    if (sat.tag) {
      assert.equal(svc[12], sat.tag, `extra tag preserved for ${svc[0]}`);
    }
  }
});

test('watch.json encodes event, slot and blackout windows as integer Unix seconds', () => {
  const synthetic = [
    {
      ...catalog[0],
      id: 'test-evt',
      event: { start: '2026-12-30T10:00:00Z', end: '2026-12-31T10:00:00Z' },
      blackout: { start: '2026-12-30T12:00:00Z', end: '2026-12-30T14:00:00Z' },
    },
    {
      ...catalog[0],
      id: 'test-slots',
      slots: [
        { start: '2026-12-30T15:00:00Z', end: '2026-12-30T15:15:00Z' },
        { start: '2026-12-31T15:00:00Z', end: '2026-12-31T15:15:00Z' },
      ],
    },
  ];
  const data = buildWatchData(bundle, synthetic);
  const evt = data.s.find((s) => s[0] === 'test-evt');
  const slt = data.s.find((s) => s[0] === 'test-slots');
  assert.deepEqual(evt?.[11], [
    ['e', Date.parse('2026-12-30T10:00:00Z') / 1000, Date.parse('2026-12-31T10:00:00Z') / 1000],
    ['b', Date.parse('2026-12-30T12:00:00Z') / 1000, Date.parse('2026-12-30T14:00:00Z') / 1000],
  ]);
  assert.deepEqual(slt?.[11], [
    [
      's',
      Date.parse('2026-12-30T15:00:00Z') / 1000,
      Date.parse('2026-12-30T15:15:00Z') / 1000,
      Date.parse('2026-12-31T15:00:00Z') / 1000,
      Date.parse('2026-12-31T15:15:00Z') / 1000,
    ],
  ]);
});
