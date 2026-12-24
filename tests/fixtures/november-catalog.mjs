import { catalog as live } from '../../src/lib/catalog.ts';

// The prediction tests run on the fixed 10 Nov 2026 orbit fixture, during ARISS SSTV Series 35. Its
// window is pinned here so that a later ISS SSTV series in the live catalogue does not change them.
export const series35 = { start: '2026-11-09T17:45:00Z', end: '2026-11-16T08:15:00Z' };
export const catalog = live.map((s) =>
  s.id === 'iss-sstv' ? { ...s, event: series35 } : s.id === 'iss-aprs' ? { ...s, blackout: series35 } : s,
);
