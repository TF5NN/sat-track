export type Satellite = {
  id: string;
  name: string;
  subtitle: string;
  norad: number;
  // 'other' = needs equipment beyond an FM handheld; only shown when the visitor asks for all satellites.
  access: 'work' | 'listen' | 'other';
  mode: 'FM voice' | 'APRS' | 'SSTV' | 'Linear SSB/CW' | 'Digipeater' | 'Digital' | 'Telemetry' | 'SSDV';
  up: number | null;
  down: number;
  // A linear transponder has a passband: down and up are its lower edges, these the upper ones.
  downHigh?: number;
  upHigh?: number;
  inverting?: boolean;
  // Set on entries built from the SatNOGS database (see extras.ts): when SatNOGS last changed them.
  satnogsUpdated?: string;
  tag?: string; // AMSAT's own tag for the service, such as "U/v" or "UHF Digi", to tell services apart
  tone: string;
  condition: string;
  notes: string;
  source: string;
  daylight?: boolean;
  uncertain?: boolean;
  event?: { start: string; end: string };
  // Separate short transmission windows inside the event, when the operator schedules single passes.
  slots?: { start: string; end: string }[];
  // A caveat about the event's schedule (such as an assumed time zone), shown in the guide, the pass
  // details and the sources notes. The banner shows eventBrief, its one-line version, instead.
  eventNote?: string;
  eventBrief?: string;
  blackout?: { start: string; end: string };
  amsat?: string; // this service's name on AMSAT's status page, for reception reports
};
export const reviewed = '2026-11-10';
export const sources = {
  fm: 'https://www.amsat.org/live-fm-satellites/',
  status: 'https://status.amsat.org/',
  statusSummary: 'https://status.amsat.org/api/v1/summary.php',
  iss: 'https://www.ariss.org/current-status-of-iss-stations.html',
  sstv: 'https://www.ariss.org/upcoming-sstv-events.html',
  images: 'https://www.amsat.org/image-transmitting-satellites/',
  packet: 'https://www.amsat.org/live-digipeater-satellites/',
  sonate:
    'https://www.informatik.uni-wuerzburg.de/raumfahrttechnik/projekte/aktive/sonate-2/information-fuer-funkamateure/',
  tle: 'https://www.amsat.org/tle/current/nasabare.txt',
  satnogs: 'https://db.satnogs.org/api/tle/',
  satnogsTransmitters: 'https://db.satnogs.org/api/transmitters/?format=json',
  satnogsDb: 'https://db.satnogs.org/',
  radioAprs:
    'https://www.verotelecom.com/Topics/VR-N76-APRS-Setup-Guide-Mastering-SSID-Path-Smart-Beaconing-tp30147.html',
  radio:
    'https://www.verotelecom.com/Topics/How-to-Track-Satellites-with-VGC-VR-N76-VR-N7600-A-Complete-SATCOM-Guide-tp30129.html',
};
// ARISS SSTV Series 36, "Holidays 2026": from about 09:45 UTC on 31 Dec 2026 to about 16:30 UTC on 8 Jan
// 2027, 437.550 MHz FM, Robot 36. ARISS on Mastodon, 30 Dec 2026 16:20 UTC (seen 31 Dec): the spacewalks
// will not delay the start, and two more days of SSTV were approved, so it now ends on 8 Jan rather than
// the 7 Jan first listed. https://mastodon.hams.social/@ARISS_Intl/117876171849206899 . The same times
// head the Libre Space forum thread (30 Dec 2026) and Amateur Radio Daily (31 Dec 2026). The ISS APRS
// blackout follows these dates.
const issEvent = { start: '2026-12-31T09:45:00Z', end: '2027-01-08T16:30:00Z' };
// ISS radios powered down for spacewalks, per ARISS "Current status of ISS stations". Status as of 22 Dec
// 2026 (still the page's latest on 1 Jan 2027): power-down 22 Dec at 17:20 UTC (Columbus, voice repeater)
// and 17:25 UTC (Zvezda, APRS), power-up "TBD". AMSAT reception reports show both radios back: the daily
// data of 30 Dec 10:50 UTC had ISS_[FM] heard 0 of 54 and ISS_[UHF_Digi] 0 of 13 over 7 days, that of
// 31 Dec 11:05 UTC 46 of 97 and 8 of 20, so both were heard again between those times, after the last
// spacewalk (29 Dec). The Zvezda radio has also been sending SSTV Series 36 since 31 Dec (images reported
// on the Libre Space forum thread, 31 Dec). iss-fm's condition and notes and iss-aprs's notes say so
// (1 Jan 2027). iss-aprs keeps issEvent's blackout; the tests rely on it. Once ARISS's status page shows
// the radios back on, set iss-fm's condition back to 'ARISS reports repeater mode' and drop the sentences
// about the 22 Dec power-down from both notes.
// US spacewalks to replace the failed Loop B cooling pump took place on 24, 27 and 29 Dec 2026. The third
// and last, on 29 Dec from 12:06 to 18:33 UTC, finished the repair (Spaceflight Now, 29 Dec 2026,
// https://spaceflightnow.com/2026/12/29/successful-spacewalk-complete-replacement-coolant-pump-up-and-running/),
// so the notes of iss-fm and iss-aprs no longer warn about them (removed 30 Dec 2026). ARISS gave no
// radio times for these, so no blackout was set.
// Dated SSTV events, keyed by catalogue id: partial overrides spread onto the SSTV entries below (event,
// slots, eventNote, eventBrief, condition, source). JAMX01's schedule below is the worked example of
// slots, eventNote and eventBrief (its December 2026 schedule, removed 26 Dec 2026, is in this file as of
// commit 69bdd59).
// JAMX01 SSTV schedule for 29 Dec 2026 to 30 Jan 2027, "Jing'an Dream Star (JAMX01) – December 2026 -
// January 2027 Transmission Schedule", posted 29 Dec 2026 by BY7070SWL on the Libre Space forum (CZ-6C
// launch thread, post #318) from the operator's WeChat article: 435.175 MHz, SSTV Robot 36; CW beacon
// days left out. As in December, the table headings label the times CST without spelling it out. The
// times below are as posted, read as China Standard Time (+08:00): a forum reply to the December
// schedule said Beijing time, and only then does each window open within 70 s of JAMX01 rising over
// Shanghai, with peak elevations within a few degrees of the posted ones (checked 31 Dec 2026 with the
// orbital elements of 30 Dec). As US Central Time or UTC every window would be below Shanghai's horizon.
// December's images and voice messages fell inside that schedule's windows read the same way.
// Outside these windows JAMX01 shows no passes: remove this block once the last window has ended
// (30 Jan 2027, 03:30 UTC) and set sstvEvents back to {}.
const jamxSlots = (
  [
    ['2026-12-29', '10:06:40', '10:20:00'],
    ['2026-12-31', '11:22:17', '11:35:37'],
    ['2027-01-01', '11:11:55', '11:25:15'],
    ['2027-01-01', '21:48:40', '22:02:00'],
    ['2027-01-02', '11:03:03', '11:16:23'],
    ['2027-01-05', '10:33:40', '10:47:00'],
    ['2027-01-07', '10:14:42', '10:28:02'],
    ['2027-01-09', '09:55:53', '10:09:13'],
    ['2027-01-12', '11:01:20', '11:14:40'],
    ['2027-01-14', '10:42:06', '10:55:26'],
    ['2027-01-16', '10:22:58', '10:36:18'],
    ['2027-01-19', '09:54:30', '10:07:50'],
    ['2027-01-21', '11:09:27', '11:22:47'],
    ['2027-01-23', '10:50:02', '11:03:22'],
    ['2027-01-26', '10:21:07', '10:34:27'],
    ['2027-01-28', '10:02:00', '10:15:20'],
    ['2027-01-30', '11:17:05', '11:30:25'],
  ] as const
).map(([day, from, to]) => ({ start: `${day}T${from}+08:00`, end: `${day}T${to}+08:00` }));
const jamxEvent: Partial<Satellite> = {
  event: { start: jamxSlots[0].start, end: jamxSlots[jamxSlots.length - 1].end },
  slots: jamxSlots,
  condition: 'Scheduled SSTV windows · 29 Dec–30 Jan',
  eventNote:
    'The schedule labels its times CST without spelling it out. We read that as China Standard Time (UTC+8), not US Central: a forum reply to the operator’s December schedule said Beijing time, and only then does each window open as JAMX01 rises over Shanghai. The images and the students’ recorded voice messages heard in December fell inside that schedule’s windows read the same way. The windows are passes over Shanghai, so only stations in East Asia are in range.',
  eventBrief: 'Posted as CST, read as China time (UTC+8). Details in the satellite guide.',
  source: 'https://community.libre.space/t/cz-6c-launches-jamx01-by70-4-2026-08-25-03-30utc/15173/318',
};
const sstvEvents: Record<string, Partial<Satellite>> = { 'jamx-sstv': jamxEvent };
export const catalog: Satellite[] = [
  {
    id: 'so50',
    amsat: 'SO-50_[FM]',
    name: 'SO-50',
    subtitle: 'SaudiSat-1C',
    norad: 27607,
    access: 'work',
    mode: 'FM voice',
    up: 145.85,
    down: 436.795,
    tone: '67.0 Hz',
    condition: 'FM repeater · check reports',
    notes: 'If the timer is off, arm with 74.4 Hz for 2 seconds; then use 67 Hz. Timer lasts 10 minutes.',
    source: sources.fm,
  },
  {
    id: 'ao123',
    amsat: 'AO-123_[FM]',
    name: 'AO-123',
    subtitle: 'ASRTU-1 / RS64S',
    norad: 61781,
    access: 'work',
    mode: 'FM voice',
    up: 145.85,
    down: 435.4,
    tone: '67.0 Hz',
    condition: 'FM repeater · check reports',
    notes:
      'The uplink is shared with other FM satellites. Point at the intended spacecraft and confirm its downlink before calling.',
    source: sources.fm,
  },
  {
    id: 'iss-fm',
    amsat: 'ISS_[FM]',
    name: 'ISS',
    subtitle: 'Columbus voice repeater',
    norad: 25544,
    access: 'work',
    mode: 'FM voice',
    up: 145.99,
    down: 437.8,
    tone: '67.0 Hz',
    condition: 'AMSAT reports: heard again by 31 Dec',
    notes:
      'EVA, school contacts and other operations can interrupt the repeater. Check ARISS before a pass. The repeater was switched off for spacewalks on 22 Dec. ARISS’s status page still shows that power-down with no time for switching it back on, but stations reporting to AMSAT have heard it again since 30–31 Dec, after none did from 23 Dec.',
    source: sources.iss,
  },
  {
    id: 'io86-fm',
    amsat: 'IO-86_[FM]',
    name: 'IO-86',
    subtitle: 'LAPAN-A2 · voice repeater',
    norad: 40931,
    access: 'work',
    mode: 'FM voice',
    up: 145.88,
    down: 435.88,
    tone: '88.5 Hz',
    condition: 'Scheduled · check operator activation',
    notes:
      'Near-equatorial orbit. Use the current operator schedule and listen for the downlink before calling.',
    source: sources.fm,
  },
  {
    id: 'ao91',
    amsat: 'AO-91_[FM]',
    uncertain: true,
    name: 'AO-91',
    subtitle: 'RadFxSat / Fox-1B',
    norad: 43017,
    access: 'work',
    mode: 'FM voice',
    up: 435.25,
    down: 145.96,
    tone: 'None (carrier operated)',
    condition: 'Sunlight only · degraded battery',
    notes:
      'No uplink tone required in the present carrier-operated mode. Use only the sunlit window shown; expect dropouts.',
    daylight: true,
    source: 'https://www.amsat.org/two-way-satellites/ao-91/',
  },
  {
    id: 'lilac',
    amsat: 'CAS-3H_[FM]',
    name: 'LilacSat-2',
    subtitle: 'CAS-3H',
    norad: 40908,
    access: 'work',
    mode: 'FM voice',
    up: 144.35,
    down: 437.2,
    tone: 'None',
    condition: 'Unscheduled · listen first',
    notes:
      'Repeater activation is irregular. Telemetry on the downlink does not mean the voice repeater is enabled.',
    source: sources.fm,
  },
  {
    id: 'po101',
    amsat: 'PO-101_[FM]',
    name: 'PO-101',
    subtitle: 'Diwata-2',
    norad: 43678,
    access: 'work',
    mode: 'FM voice',
    up: 437.5,
    down: 145.9,
    tone: '141.3 Hz',
    condition: 'Uncertain · battery / schedule',
    notes:
      'AMSAT flags deteriorating operation. Only try when the operator announces activation and the downlink is heard.',
    source: sources.fm,
  },
  {
    id: 'rs95-fm',
    amsat: 'RS95S_[FM]',
    name: 'RS95S',
    subtitle: 'QMR-KWT-2 · repeater',
    norad: 67291,
    access: 'work',
    mode: 'FM voice',
    up: 145.92,
    down: 436.95,
    tone: '67.0 Hz',
    condition: 'Testing · activation required',
    notes:
      'Experimental FM access during announced tests. Listen first; the same downlink also carries SSTV.',
    source: sources.fm,
  },
  ...[
    [1, 63217],
    [2, 63219],
    [3, 63218],
    [4, 63213],
    [5, 63214],
    [6, 63215],
    [7, 63238],
    [8, 63239],
    [9, 63237],
  ].map(([n, norad]): Satellite => ({
    id: `tevel${n}`,
    amsat: `TEVEL2-${n}_[FM]`,
    name: `TEVEL2-${n}`,
    subtitle: 'TEVEL2 constellation',
    norad,
    access: 'work',
    mode: 'FM voice',
    up: 145.97,
    down: 436.4,
    tone: 'None',
    condition: 'Unreliable · software resets',
    notes:
      'Owner reports software resets and unreliable repeater operation. Confirm voice activity; the BPSK beacon is not proof of an open repeater.',
    source: 'https://www.amsat.org/two-way-satellites/tevel2-constellation/',
  })),
  {
    id: 'sonate-aprs',
    amsat: 'SONATE-2_[VHF_Digi]',
    name: 'SONATE-2',
    subtitle: 'DP0SNX · packet digipeater',
    norad: 59112,
    access: 'work',
    mode: 'APRS',
    up: 145.825,
    down: 145.825,
    tone: 'None',
    condition: 'APRS setup required · check schedule',
    notes:
      '1200 baud AFSK. Set a satellite APRS profile and path DP0SNX in the HT app; verify the radio accepts it. Greeting every 2 minutes when active. Paused for SSTV.',
    source: sources.sonate,
  },
  {
    id: 'io86-aprs',
    amsat: 'IO-86_[VHF_Digi]',
    name: 'IO-86',
    subtitle: 'LAPAN-A2 · YB0X packet digipeater',
    norad: 40931,
    access: 'work',
    mode: 'APRS',
    up: 145.825,
    down: 145.825,
    tone: 'None',
    condition: 'Scheduled · APRS setup required',
    notes:
      '1200 baud AFSK. Check the schedule and configure the satellite path YB0X (ARISS is also listed). Requires a compatible packet profile; ordinary FM audio alone cannot send APRS.',
    source: sources.packet,
  },
  {
    id: 'no44',
    amsat: 'NO-44_[VHF_Digi]',
    name: 'NO-44',
    subtitle: 'PCsat · packet reception',
    norad: 26931,
    access: 'listen',
    mode: 'APRS',
    up: null,
    down: 145.825,
    tone: 'None',
    condition: 'Receive only · recovery restrictions',
    notes:
      '1200 baud AFSK: use the radio’s packet decoder or an external audio decoder. The operator prohibits digipeating via W3ADO-1 in recovery mode; this planner therefore offers reception only.',
    source: 'https://www.aprs.org/pcsat.html',
  },
  {
    id: 'iss-aprs',
    amsat: 'ISS_[UHF_Digi]',
    name: 'ISS',
    subtitle: 'RS0ISS · packet digipeater',
    norad: 25544,
    access: 'work',
    mode: 'APRS',
    up: 437.825,
    down: 437.825,
    tone: 'None',
    condition: 'Testing · APRS setup required',
    blackout: issEvent,
    notes:
      'ARISS currently lists 437.825 MHz for APRS, superseding the usual 145.825 MHz. Verify path ARISS and 1200 baud AFSK support in the HT app. Unavailable during the scheduled SSTV window. The Zvezda radio, which carries APRS, was switched off for spacewalks on 22 Dec. ARISS’s status page gives no time for switching it back on, but stations reporting to AMSAT heard APRS again on 30–31 Dec, and the same radio has been sending the SSTV series since 31 Dec.',
    source: sources.iss,
  },
  {
    id: 'iss-sstv',
    amsat: 'ISS_[SSTV]',
    name: 'ISS',
    subtitle: 'Series 36 · Holidays 2026',
    norad: 25544,
    access: 'listen',
    mode: 'SSTV',
    up: null,
    down: 437.55,
    tone: 'None',
    condition: 'Scheduled · 31 Dec–8 Jan',
    event: issEvent,
    notes:
      'Robot 36: 36 seconds of image, then 2 minutes off. Feed or record FM audio into an SSTV decoder. This dated event overrides older 145.800 MHz / PD120 listings. ARISS gives the start (31 Dec, 09:45 UTC) and end (8 Jan, 16:30 UTC) as approximate, and added two days on 30 Dec.',
    source: sources.sstv,
  },
  {
    id: 'sonate-sstv',
    amsat: 'SONATE-2_[SSTV]',
    name: 'SONATE-2',
    subtitle: 'Camera images · Martin M1',
    norad: 59112,
    access: 'listen',
    mode: 'SSTV',
    up: null,
    down: 145.88,
    tone: 'None',
    condition: 'Event only · no current window verified',
    notes:
      '500 mW SSTV in Martin M1. Decode the FM audio on a phone or computer. Check the operator’s schedule; a geometric pass is not an announced transmission.',
    source: sources.sonate,
  },
  {
    id: 'rs38',
    amsat: 'RS38S_[SSTV]',
    name: 'RS38S',
    subtitle: 'VIZARD-meteo · Robot 36',
    norad: 57189,
    access: 'listen',
    mode: 'SSTV',
    up: null,
    down: 437.825,
    tone: 'None',
    condition: 'Intermittent · check schedule',
    notes:
      'Robot 36 images during activations. Record FM audio for decoding. Other spacecraft can share this channel; identify this one by pass timing and pointing.',
    source: sources.images,
  },
  {
    id: 'rs95-sstv',
    amsat: 'RS95S_[SSTV]',
    name: 'RS95S',
    subtitle: 'QMR-KWT-2 · Robot 36',
    norad: 67291,
    access: 'listen',
    mode: 'SSTV',
    up: null,
    down: 436.95,
    tone: 'None',
    condition: 'Event only · check schedule',
    notes:
      'Robot 36 SSTV during announced activations; use an audio decoder. Repeater and image activity share this downlink.',
    source: sources.images,
  },
  {
    id: 'io86-sstv',
    amsat: 'IO-86_[SSTV]',
    name: 'IO-86',
    subtitle: 'LAPAN-A2 · PD50 images',
    norad: 40931,
    access: 'listen',
    mode: 'SSTV',
    up: null,
    down: 435.88,
    tone: 'None',
    condition: 'Scheduled · check image activation',
    notes:
      'PD50 SSTV over FM. Feed or record audio into an SSTV decoder. Image and voice operation share this downlink; consult the operator schedule.',
    source: sources.images,
  },
  ...(
    [
      ['hc1px', 'HC1PX', 'GALAPAGOS-UTE-SWSU', 67279, 437.05, 'Robot 36'],
      ['rs18', 'RS18S', 'SakhaCube-Cholbon', 67290, 437.35, 'Robot 36'],
      ['rs27', 'RS27S', 'UTMN-2', 57203, 436.125, 'Robot 36 / 72'],
      ['rs40', 'RS40S', 'UmKA-1', 57172, 437.625, 'Robot 36'],
      ['rs57', 'RS57S', 'Monitor-4', 57182, 436.08, 'Robot 36'],
      ['rs58', 'RS58S', 'Monitor-3', 57180, 435.29, 'Robot 36'],
      ['rs83-sstv', 'RS83S', 'Lobachevsky', 67284, 436.32, 'SSTV'],
      ['rs90-sstv', 'RS90S', 'Luča-1', 67287, 437.18, 'Robot 36'],
      ['jamx-sstv', 'JAMX01', 'JAMX01', 100470, 435.175, 'Robot 36'],
    ] as const
  ).map(([id, name, subtitle, norad, down, format]): Satellite => ({
    id,
    amsat: `${name}_[SSTV]`,
    name,
    subtitle: `${subtitle} · ${format}`,
    norad,
    down,
    access: 'listen',
    mode: 'SSTV',
    up: null,
    tone: 'None',
    condition: 'Intermittent · check image schedule',
    notes: `Receive FM audio with an SSTV decoder; ${format === 'SSTV' ? 'use the mode announced for the event' : `select ${format}`}. Images are sent during activations, not every pass. Digital telemetry on the same channel is not an SSTV image.`,
    source: sources.images,
    // A dated event (see sstvEvents above) adds its window and may replace condition and source.
    ...sstvEvents[id],
  })),
  {
    id: 'rs83-fm',
    amsat: 'RS83S_[FM]',
    name: 'RS83S',
    subtitle: 'Lobachevsky · voice repeater',
    norad: 67284,
    access: 'work',
    mode: 'FM voice',
    up: 435.5,
    down: 145.91,
    tone: '67.0 Hz',
    uncertain: true,
    condition: 'Experimental · verify activation',
    notes:
      'Operator lists a 500 mW cross-band FM repeater. Keep transmissions short to avoid overheating; listen for voice activity and check operator reports before trying.',
    source: 'https://spacepi.space/satellites/lobachevskij/',
  },
  {
    // Not in AMSAT's nasabare.txt yet: orbital elements come from the SatNOGS TLE feed,
    // which the daily job already downloads in full. NORAD 101101 arrives as Alpha-5 "A1101".
    // AMSAT's status page already lists it, so reception reports work.
    id: 'so131-fm',
    amsat: 'SO-131_[V/u_FM]',
    name: 'SO-131',
    subtitle: 'UNNE-1B / HADES-E2 · AMSAT-EA',
    norad: 101101,
    access: 'work',
    mode: 'FM voice',
    up: 145.925,
    down: 436.888,
    tone: 'None',
    // AMSAT-EA keeps Wednesdays for digital modes from 25 Nov 2026 (EB1AO, 18 Nov 2026, quoted in
    // ANS-340, 6 Dec 2026). No hours or time zone given, so Wednesday passes are not hidden; the
    // owner chose a note over hiding them (10 Dec 2026).
    // AMSAT's Live FM Satellites page (updated 17 Dec 2026, seen 19 Dec 2026): it may be a narrow FM
    // repeater though wide FM seems to work, and its 200 bps telemetry overrides the downlink and can
    // interrupt QSOs.
    condition: 'FM repeater · digital modes only on Wednesdays',
    notes:
      'PocketQube launched 1 Oct 2026, designated SO-131 on 15 Nov 2026. No uplink tone. Wednesdays are reserved for digital modes: it can still be worked then, but with digital modes, not FM voice. AMSAT says it may be a narrow FM repeater, though wide FM seems to work, and that its 200 bps telemetry can briefly take over the downlink in the middle of a QSO. Keep calls short and listen before calling.',
    source: 'https://db.satnogs.org/satellite/AZNB-1972-1511-6151-8557',
  },
];
export const uncertain = (s: Satellite) =>
  !!s.uncertain || s.id.startsWith('tevel') || ['po101', 'rs95-fm', 'lilac'].includes(s.id);
export const band = (f: number | null) =>
  f === null ? 'none' : f < 30.1 ? '10m' : f < 200 ? '2m' : f < 500 ? '70cm' : 'microwave';
export const bandLabel = (b: string) =>
  ({ none: 'No uplink', '10m': '10 m', '2m': '2 m', '70cm': '70 cm', microwave: 'Microwave' })[b] ?? b;
export const frequency = (f: number | null) => (f === null ? '—' : f.toFixed(3));
/** A single frequency, or a passband as "435.610–435.670". */
export const frequencyRange = (low: number | null, high?: number) =>
  low === null ? '—' : high && high !== low ? `${low.toFixed(3)}–${high.toFixed(3)}` : low.toFixed(3);
