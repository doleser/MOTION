/**
 * Builds the Seattle court import from OpenStreetMap and Seattle Parks.
 *
 *   node scripts/import-courts/import-courts.mts            # download fresh data
 *   node scripts/import-courts/import-courts.mts --cached   # reuse the last download
 *
 * Needs Node 22.18 or later, which runs TypeScript directly. Writes three files:
 *
 *   supabase/courts_seattle.sql           the import. Apply it with `supabase db query -f`.
 *   supabase/courts_seattle_rollback.sql  undoes it, keeping any court that's in use.
 *   supabase/courts_seattle.csv           every candidate court and what happened to it,
 *                                         so a person can check the names.
 *
 * One row per park: basketball pitches in the same park or school that are
 * within 200 m of each other become one court. A Seattle Parks point within
 * 75 m of an OpenStreetMap pitch is the same court, so it only supplies the
 * official park name.
 *
 * A court's name comes from the first of these that has one:
 *   1. name-overrides.json (hand fixes, keyed by `way/<id>` or `pma/<PMAID>`)
 *   2. the Seattle Parks point for that park
 *   3. the pitch's own OpenStreetMap name
 *   4. the OpenStreetMap park, school, or other named area the pitch is in
 * A court without a name isn't imported. Give it one in name-overrides.json
 * and run the script again.
 *
 * The SQL never changes a row that's already in the database. It skips any
 * court that has the same (source, source_ref) as an existing row or is within
 * 75 m of one, so running it twice adds nothing the second time.
 */
// tsconfig only loads Jest's global types; this script runs in Node.
/// <reference types="node" />
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const SCRIPT_DIR = fileURLToPath(new URL('.', import.meta.url));
const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const CACHE_DIR = join(SCRIPT_DIR, '.cache');
const OVERRIDES_FILE = join(SCRIPT_DIR, 'name-overrides.json');
const SEED_FILE = join(REPO_ROOT, 'supabase', 'seed.sql');
const SQL_FILE = join(REPO_ROOT, 'supabase', 'courts_seattle.sql');
const ROLLBACK_FILE = join(REPO_ROOT, 'supabase', 'courts_seattle_rollback.sql');
const CSV_FILE = join(REPO_ROOT, 'supabase', 'courts_seattle.csv');

/** Generic, so the request doesn't identify anyone. */
const USER_AGENT = 'court-import-script/1.0';

const OVERPASS_URLS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

/**
 * Basketball pitches in Seattle (with a center point), then every named park,
 * school, or other area that contains one of their nodes (with its outline).
 */
const OVERPASS_QUERY = `[out:json][timeout:120];
area["name"="Seattle"]["boundary"="administrative"]["admin_level"="8"]->.sea;
nwr["leisure"="pitch"]["sport"~"(^|;)basketball(;|$)"](area.sea)->.pitches;
.pitches out center tags;
(node.pitches; node(w.pitches); way(r.pitches); node(w);)->.pitch_nodes;
.pitch_nodes is_in->.areas;
(
  area.areas["name"]["leisure"];
  area.areas["name"]["amenity"];
  area.areas["name"]["landuse"];
)->.named;
(way(pivot.named); relation(pivot.named););
out geom;`;

/** Seattle Parks' Basketball Court Points (ArcGIS), one point per park. */
const PARKS_URL =
  'https://services.arcgis.com/ZOyb2t4B0UYuYNYH/arcgis/rest/services/Basketball_Court_Points/FeatureServer/0/query?' +
  new URLSearchParams({
    where: '1=1',
    outFields: 'PMAID,PARKNAME,ADDRESS,TYPE,NUMBEROFCOURTS,GIS_EDT_DT',
    outSR: '4326',
    f: 'json',
  }).toString();

/** Two courts closer than this are the same court. */
const NEAR_M = 75;
/**
 * Pitches in the same park this close together become one court. The court's
 * point is their center, so it stays inside check_in's 150 m of every hoop.
 */
const SAME_PARK_M = 200;
/** A pitch outside every park polygon belongs to a Seattle Parks point this close. */
const PARKS_POINT_M = 150;

/** OpenStreetMap `access` values that mean the public can't use the court. */
const PRIVATE_ACCESS = new Set(['private', 'no']);
/** Named areas that aren't places a court can be named after. */
const NOT_A_PLACE = new Set(['pitch', 'track']);
/** Names that say nothing about where the court is. */
const GENERIC_NAME = /^(basketball|basketball courts?|basketball hoops?|courts?|hoops?|pitch|half court|full court)$/i;

// ---------- Types ----------

interface LatLng {
  lat: number;
  lng: number;
}

type Surface = 'asphalt' | 'concrete' | 'wood' | 'other';

/** What the import does with a candidate court. */
type Action =
  | 'insert' // in the SQL
  | 'existing' // already in the database (same id, or within NEAR_M of a row)
  | 'merged' // a Seattle Parks point that's the same court as an OpenStreetMap pitch
  | 'private' // access=private on the pitch or on the area around it
  | 'skip' // skipped in name-overrides.json
  | 'unnamed'; // no name found; add one to name-overrides.json

interface OsmPoint {
  lat: number;
  lon: number;
}

interface OsmElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: OsmPoint;
  bounds?: {minlat: number; minlon: number; maxlat: number; maxlon: number};
  geometry?: (OsmPoint | null)[];
  members?: {type: string; ref: number; role: string; geometry?: (OsmPoint | null)[]}[];
  tags?: Record<string, string>;
}

interface OverpassResponse {
  osm3s?: {timestamp_osm_base?: string};
  remark?: string;
  elements: OsmElement[];
}

interface ParksResponse {
  features?: {attributes: Record<string, string | number | null>; geometry?: {x: number; y: number}}[];
  exceededTransferLimit?: boolean;
  error?: {message?: string};
}

/** A named OpenStreetMap area (park, school, ...) that contains a pitch. */
interface Area {
  ref: string;
  name: string;
  access: string | undefined;
  /** Bounding-box area in square degrees, only for picking the smallest. */
  size: number;
  element: OsmElement;
}

interface Pitch extends LatLng {
  ref: string;
  tags: Record<string, string>;
  /** The smallest named area the pitch is in. */
  area: Area | null;
  /** Why the public can't use it, or null. */
  privateBecause: string | null;
}

interface ParksPoint extends LatLng {
  /** `pma/<PMAID>`. PMAID is the park's id; OBJECTID changes on every refresh. */
  ref: string;
  name: string;
  type: string | null;
  courtCount: number | null;
  address: string | null;
  /** The OpenStreetMap pitch within NEAR_M, if any. */
  pitch: Pitch | null;
  /** The court that took this point's name, if any. */
  usedBy: Court | null;
}

interface ExistingRow extends LatLng {
  name: string;
  source: string;
  sourceRef: string;
}

interface Override {
  name?: string;
  skip?: boolean;
  note?: string;
}

interface Court extends LatLng {
  action: Action;
  name: string;
  nameSource: string;
  source: 'osm' | 'seattle_parks';
  sourceRef: string;
  lit: boolean | null;
  indoor: boolean | null;
  hoopCount: number | null;
  surface: Surface | null;
  /** Other OpenStreetMap pitches merged into this court. */
  mergedRefs: string[];
  /** The area or Seattle Parks point the court belongs to. */
  place: string;
  note: string;
  tags: string;
}

// ---------- Download ----------

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Tries each URL in turn and backs off between rounds, since the public
 * Overpass servers are often busy. A 4xx other than 429 fails right away.
 */
async function fetchJson(label: string, urls: string[], init: RequestInit): Promise<unknown> {
  const waitsSeconds = [0, 15, 30, 60, 120, 120];
  let lastProblem = '';
  for (const wait of waitsSeconds) {
    if (wait > 0) {
      console.log(`  ${label}: ${lastProblem}; trying again in ${wait}s`);
      await sleep(wait * 1000);
    }
    for (const url of urls) {
      const host = new URL(url).host;
      let response: Response;
      try {
        response = await fetch(url, {
          ...init,
          headers: {'User-Agent': USER_AGENT},
          signal: AbortSignal.timeout(180_000),
        });
      } catch (error) {
        lastProblem = `${host}: ${(error as Error).message}`;
        continue;
      }
      if (response.ok) {
        return response.json();
      }
      lastProblem = `${host} answered ${response.status}`;
      if (response.status < 500 && response.status !== 429) {
        throw new Error(`${label}: ${lastProblem}: ${await response.text()}`);
      }
    }
  }
  throw new Error(`${label}: gave up (${lastProblem})`);
}

async function fetchOverpass(): Promise<OverpassResponse> {
  const data = (await fetchJson('OpenStreetMap', OVERPASS_URLS, {
    method: 'POST',
    body: new URLSearchParams({data: OVERPASS_QUERY}),
  })) as OverpassResponse;
  // Overpass reports a timeout or out-of-memory as a 200 with a remark.
  if (data.remark?.includes('error')) {
    throw new Error(`OpenStreetMap: ${data.remark}`);
  }
  if (!data.elements?.length) {
    throw new Error('OpenStreetMap: no elements came back');
  }
  return data;
}

async function fetchParks(): Promise<ParksResponse> {
  const data = (await fetchJson('Seattle Parks', [PARKS_URL], {method: 'GET'})) as ParksResponse;
  if (data.error) {
    throw new Error(`Seattle Parks: ${data.error.message ?? JSON.stringify(data.error)}`);
  }
  if (data.exceededTransferLimit) {
    throw new Error('Seattle Parks: more points than one request returns; add paging');
  }
  if (!data.features?.length) {
    throw new Error('Seattle Parks: no points came back');
  }
  return data;
}

/** Downloads, or with --cached reads the last download from .cache/. */
async function load<T>(name: string, useCache: boolean, download: () => Promise<T>): Promise<T> {
  const file = join(CACHE_DIR, `${name}.json`);
  if (useCache) {
    if (!existsSync(file)) {
      throw new Error(`No cached ${name} data; run without --cached first.`);
    }
    return JSON.parse(readFileSync(file, 'utf8')) as T;
  }
  console.log(`Downloading ${name}...`);
  const data = await download();
  mkdirSync(CACHE_DIR, {recursive: true});
  writeFileSync(file, JSON.stringify(data));
  return data;
}

// ---------- Local files ----------

/** The courts seed.sql puts in every database. Hosted had exactly these on Dec 1. */
function readExistingRows(): ExistingRow[] {
  const sql = readFileSync(SEED_FILE, 'utf8');
  const row =
    /\(\s*'((?:[^']|'')*)',\s*'SRID=4326;POINT\((-?[\d.]+) (-?[\d.]+)\)'.*?'(osm|seattle_parks|manual)',\s*'((?:[^']|'')*)'/g;
  const rows = [...sql.matchAll(row)].map((match) => ({
    name: match[1].replaceAll("''", "'"),
    lng: Number(match[2]),
    lat: Number(match[3]),
    source: match[4],
    sourceRef: match[5].replaceAll("''", "'"),
  }));
  if (rows.length === 0) {
    throw new Error(`Found no courts in ${SEED_FILE}; did its format change?`);
  }
  return rows;
}

function readOverrides(): Map<string, Override> {
  const raw = JSON.parse(readFileSync(OVERRIDES_FILE, 'utf8')) as Record<string, Override>;
  const overrides = new Map<string, Override>();
  for (const [ref, override] of Object.entries(raw)) {
    if (ref.startsWith('_')) {
      continue; // A comment.
    }
    if (!override.name === !override.skip) {
      throw new Error(`name-overrides.json: ${ref} needs a "name" or "skip": true, not both`);
    }
    overrides.set(ref, override);
  }
  return overrides;
}

// ---------- Geometry ----------

function distanceM(a: LatLng, b: LatLng): number {
  const earthRadius = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * earthRadius * Math.asin(Math.sqrt(h));
}

function nearest<T extends LatLng>(from: LatLng, candidates: T[]): {item: T; distance: number} | null {
  let best: {item: T; distance: number} | null = null;
  for (const item of candidates) {
    const distance = distanceM(from, item);
    if (!best || distance < best.distance) {
      best = {item, distance};
    }
  }
  return best;
}

/**
 * Even-odd test over every edge of the area's outline. For a multipolygon it
 * counts edges of the outer and inner ways together, so holes work without
 * assembling the rings.
 */
function contains(element: OsmElement, point: LatLng): boolean {
  const lines =
    element.type === 'way'
      ? [element.geometry ?? []]
      : (element.members ?? []).filter((m) => m.type === 'way' && m.role !== 'label').map((m) => m.geometry ?? []);
  let inside = false;
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1];
      const b = line[i];
      if (!a || !b) {
        continue;
      }
      if (a.lat > point.lat !== b.lat > point.lat) {
        const crossLng = a.lon + ((point.lat - a.lat) * (b.lon - a.lon)) / (b.lat - a.lat);
        if (point.lng < crossLng) {
          inside = !inside;
        }
      }
    }
  }
  return inside;
}

function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

// ---------- OpenStreetMap ----------

function osmRef(element: {type: string; id: number}): string {
  return `${element.type}/${element.id}`;
}

function yesNo(value: string | undefined): boolean | null {
  if (value === 'yes') {
    return true;
  }
  if (value === 'no') {
    return false;
  }
  return null;
}

function surfaceOf(value: string | undefined): Surface | null {
  if (value === undefined) {
    return null;
  }
  return value === 'asphalt' || value === 'concrete' || value === 'wood' ? value : 'other';
}

function hoopsOf(value: string | undefined): number | null {
  return value !== undefined && /^\d+$/.test(value) && Number(value) > 0 ? Number(value) : null;
}

function cleanName(value: string | undefined | null): string | null {
  const name = (value ?? '').replace(/\s+/g, ' ').trim();
  return name && !GENERIC_NAME.test(name) ? name : null;
}

/** Splits the Overpass answer into pitches (from `out center`) and areas (from `out geom`). */
function readOsm(data: OverpassResponse): {pitches: Pitch[]; privatePitches: Pitch[]} {
  const areas: Area[] = [];
  const pitchElements: OsmElement[] = [];
  for (const element of data.elements) {
    if (element.type === 'node' || element.center) {
      pitchElements.push(element);
    } else if (element.bounds) {
      const tags = element.tags ?? {};
      const name = cleanName(tags.name);
      if (name && !NOT_A_PLACE.has(tags.leisure ?? '')) {
        const {minlat, minlon, maxlat, maxlon} = element.bounds;
        areas.push({
          ref: osmRef(element),
          name,
          access: tags.access,
          size: (maxlat - minlat) * (maxlon - minlon),
          element,
        });
      }
    }
  }

  const pitches: Pitch[] = [];
  const privatePitches: Pitch[] = [];
  for (const element of pitchElements) {
    const point = element.center ?? {lat: element.lat ?? NaN, lon: element.lon ?? NaN};
    const pitch: Pitch = {
      ref: osmRef(element),
      tags: element.tags ?? {},
      lat: point.lat,
      lng: point.lon,
      area: null,
      privateBecause: null,
    };
    const around = areas.filter((area) => contains(area.element, pitch)).sort((a, b) => a.size - b.size);
    pitch.area = around[0] ?? null;
    const privateArea = around.find((area) => PRIVATE_ACCESS.has(area.access ?? ''));
    if (PRIVATE_ACCESS.has(pitch.tags.access ?? '')) {
      pitch.privateBecause = `access=${pitch.tags.access}`;
    } else if (privateArea) {
      pitch.privateBecause = `in ${privateArea.name}, which has access=${privateArea.access}`;
    }
    (pitch.privateBecause ? privatePitches : pitches).push(pitch);
  }
  return {pitches, privatePitches};
}

function readParks(data: ParksResponse): ParksPoint[] {
  const points: ParksPoint[] = [];
  const seen = new Set<string>();
  for (const feature of data.features ?? []) {
    const a = feature.attributes;
    const pmaid = String(a.PMAID ?? '').trim();
    const name = cleanName(a.PARKNAME as string | null);
    if (!pmaid || !name || !feature.geometry) {
      throw new Error(`Seattle Parks point without a PMAID, name, or location: ${JSON.stringify(a)}`);
    }
    const ref = `pma/${pmaid}`;
    if (seen.has(ref)) {
      throw new Error(`Two Seattle Parks points share PMAID ${pmaid}; source_ref needs another id`);
    }
    seen.add(ref);
    points.push({
      ref,
      name,
      type: (a.TYPE as string | null) ?? null,
      courtCount: typeof a.NUMBEROFCOURTS === 'number' ? a.NUMBEROFCOURTS : null,
      address: (a.ADDRESS as string | null) ?? null,
      lat: feature.geometry.y,
      lng: feature.geometry.x,
      pitch: null,
      usedBy: null,
    });
  }
  return points;
}

/** A full court has 2 hoops and a half court 1. "Both" doesn't say how many of each. */
function parksHoops(point: ParksPoint): number | null {
  if (!point.courtCount || point.courtCount <= 0) {
    return null;
  }
  if (point.type === 'Half') {
    return point.courtCount;
  }
  if (point.type === 'Full') {
    return point.courtCount * 2;
  }
  return null;
}

// ---------- Building courts ----------

/** True if any pitch says yes, false if every pitch says no, otherwise unknown. */
function mergeFlags(values: (boolean | null)[]): boolean | null {
  if (values.includes(true)) {
    return true;
  }
  return values.length > 0 && values.every((value) => value === false) ? false : null;
}

function describeTags(pitch: Pitch): string {
  const keys = ['name', 'access', 'hoops', 'surface', 'lit', 'indoor', 'sport'];
  const tags = keys.filter((key) => pitch.tags[key] !== undefined).map((key) => `${key}=${pitch.tags[key]}`);
  return `${pitch.ref}: ${tags.join(' ')}`;
}

function describeParks(point: ParksPoint): string {
  return `${point.ref}: ${point.name}, ${point.type ?? '?'} x${point.courtCount ?? '?'}, ${point.address ?? 'no address'}`;
}

/** Sorts `way/` before `node/` before `relation/`, then by id, for a stable source_ref. */
function compareRefs(a: string, b: string): number {
  const rank = (ref: string) => ['way', 'node', 'relation'].indexOf(ref.split('/')[0]);
  return rank(a) - rank(b) || Number(a.split('/')[1]) - Number(b.split('/')[1]);
}

/** The existing row with one of these OpenStreetMap refs, or within NEAR_M of one of these points. */
function findExisting(points: LatLng[], osmRefs: string[], existing: ExistingRow[]): ExistingRow | null {
  return (
    existing.find((row) => row.source === 'osm' && osmRefs.includes(row.sourceRef)) ??
    existing.find((row) => points.some((point) => distanceM(point, row) <= NEAR_M)) ??
    null
  );
}

/** Pitch → the key of the place it belongs to, or null if it's on its own. */
function placeKey(pitch: Pitch, parksPoints: ParksPoint[]): string | null {
  if (pitch.area) {
    return pitch.area.ref;
  }
  const closest = nearest(pitch, parksPoints);
  if (closest && closest.distance <= PARKS_POINT_M) {
    // If that point belongs to a pitch in a park polygon, this pitch is in that park too.
    return closest.item.pitch?.area?.ref ?? closest.item.ref;
  }
  return null;
}

/** Groups pitches into courts: same place and within SAME_PARK_M, or both on their own and within NEAR_M. */
function groupPitches(pitches: Pitch[], parksPoints: ParksPoint[]): {members: Pitch[]; key: string | null}[] {
  const keys = pitches.map((pitch) => placeKey(pitch, parksPoints));
  const parent = pitches.map((_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  for (let i = 0; i < pitches.length; i++) {
    for (let j = i + 1; j < pitches.length; j++) {
      const distance = distanceM(pitches[i], pitches[j]);
      const linked =
        keys[i] !== null
          ? keys[i] === keys[j] && distance <= SAME_PARK_M
          : keys[j] === null && distance <= NEAR_M;
      if (linked) {
        parent[root(i)] = root(j);
      }
    }
  }
  const groups = new Map<number, {members: Pitch[]; key: string | null}>();
  pitches.forEach((pitch, i) => {
    const group = groups.get(root(i)) ?? {members: [], key: keys[i]};
    group.members.push(pitch);
    groups.set(root(i), group);
  });
  return [...groups.values()];
}

function buildOsmCourt(
  members: Pitch[],
  key: string | null,
  parksPoints: ParksPoint[],
  existing: ExistingRow[],
  overrides: Map<string, Override>,
  usedOverrides: Set<string>,
): Court {
  const refs = members.map((pitch) => pitch.ref).sort(compareRefs);
  const lat = members.reduce((sum, pitch) => sum + pitch.lat, 0) / members.length;
  const lng = members.reduce((sum, pitch) => sum + pitch.lng, 0) / members.length;
  const area = members.find((pitch) => pitch.area)?.area ?? null;

  // The Seattle Parks point for this park: one matched to a member, or the one the place is keyed on.
  const parksCandidates = parksPoints.filter(
    (point) => (point.pitch && members.includes(point.pitch)) || point.ref === key,
  );
  const parksPoint = nearest({lat, lng}, parksCandidates)?.item ?? null;

  const hoops = members.map((pitch) => hoopsOf(pitch.tags.hoops));
  const surfaces = new Set(members.map((pitch) => surfaceOf(pitch.tags.surface)).filter((s) => s !== null));
  const court: Court = {
    action: 'insert',
    name: '',
    nameSource: '',
    source: 'osm',
    sourceRef: refs[0],
    lat: round6(lat),
    lng: round6(lng),
    lit: mergeFlags(members.map((pitch) => yesNo(pitch.tags.lit))),
    indoor: mergeFlags(members.map((pitch) => yesNo(pitch.tags.indoor))),
    hoopCount: hoops.every((n) => n !== null)
      ? hoops.reduce((sum: number, n) => sum + (n ?? 0), 0)
      : parksPoint
        ? parksHoops(parksPoint)
        : null,
    surface: surfaces.size === 1 ? [...surfaces][0] : null,
    mergedRefs: refs.slice(1),
    place: area?.name ?? (parksPoint ? `Seattle Parks ${parksPoint.ref}` : ''),
    note: '',
    tags: [...members.map(describeTags), ...(parksPoint ? [describeParks(parksPoint)] : [])].join('; '),
  };
  if (parksPoint) {
    parksPoint.usedBy = court;
  }

  const overrideRef = [...refs, ...(parksPoint ? [parksPoint.ref] : [])].find((ref) => overrides.has(ref));
  const override = overrideRef ? overrides.get(overrideRef) : undefined;
  if (overrideRef) {
    usedOverrides.add(overrideRef);
  }
  const ownName = members.map((pitch) => cleanName(pitch.tags.name)).find((name) => name) ?? null;

  const existingRow = findExisting(members, refs, existing);
  if (existingRow) {
    court.action = 'existing';
    court.note = `already in the database as ${existingRow.name} (${existingRow.source} ${existingRow.sourceRef})`;
    court.name = existingRow.name;
    court.nameSource = 'existing';
  } else if (override?.skip) {
    court.action = 'skip';
    court.note = override.note ?? 'skipped in name-overrides.json';
  } else if (override?.name) {
    court.name = override.name;
    court.nameSource = 'override';
    court.note = override.note ?? '';
  } else if (parksPoint) {
    court.name = parksPoint.name;
    court.nameSource = 'seattle_parks';
  } else if (ownName) {
    court.name = ownName;
    court.nameSource = 'osm_name';
  } else if (area) {
    court.name = area.name;
    court.nameSource = 'osm_area';
  } else {
    court.action = 'unnamed';
    court.note = 'no park or school around it; add a name or "skip": true to name-overrides.json';
  }
  return court;
}

function buildParksCourt(
  point: ParksPoint,
  existing: ExistingRow[],
  overrides: Map<string, Override>,
  usedOverrides: Set<string>,
): Court {
  const court: Court = {
    action: 'insert',
    name: point.name,
    nameSource: 'seattle_parks',
    source: 'seattle_parks',
    sourceRef: point.ref,
    lat: round6(point.lat),
    lng: round6(point.lng),
    lit: null,
    indoor: null,
    hoopCount: parksHoops(point),
    surface: null,
    mergedRefs: [],
    place: `Seattle Parks ${point.ref}`,
    note: '',
    tags: describeParks(point),
  };
  const override = overrides.get(point.ref);
  if (override) {
    usedOverrides.add(point.ref);
  }
  const existingRow = findExisting([point], [], existing);
  if (point.usedBy) {
    court.action = 'merged';
    court.note = `same court as ${point.usedBy.source} ${point.usedBy.sourceRef}`;
  } else if (existingRow) {
    court.action = 'existing';
    court.note = `already in the database as ${existingRow.name} (${existingRow.source} ${existingRow.sourceRef})`;
  } else if (override?.skip) {
    court.action = 'skip';
    court.note = override.note ?? 'skipped in name-overrides.json';
  } else if (override?.name) {
    court.name = override.name;
    court.nameSource = 'override';
    court.note = override.note ?? '';
  }
  return court;
}

function buildPrivateCourt(pitch: Pitch): Court {
  return {
    action: 'private',
    name: cleanName(pitch.tags.name) ?? pitch.area?.name ?? '',
    nameSource: '',
    source: 'osm',
    sourceRef: pitch.ref,
    lat: round6(pitch.lat),
    lng: round6(pitch.lng),
    lit: yesNo(pitch.tags.lit),
    indoor: yesNo(pitch.tags.indoor),
    hoopCount: hoopsOf(pitch.tags.hoops),
    surface: surfaceOf(pitch.tags.surface),
    mergedRefs: [],
    place: pitch.area?.name ?? '',
    note: pitch.privateBecause ?? '',
    tags: describeTags(pitch),
  };
}

// ---------- Output ----------

function sqlValue(value: string | number | boolean | null): string {
  if (value === null) {
    return 'null';
  }
  if (typeof value === 'string') {
    return `'${value.replaceAll("'", "''")}'`;
  }
  return String(value);
}

function buildSql(courts: Court[], header: string[]): string {
  const rows = courts.map(
    (court) =>
      '  (' +
      [
        sqlValue(court.name),
        sqlValue(`SRID=4326;POINT(${court.lng} ${court.lat})`),
        sqlValue(court.lit),
        sqlValue(court.indoor),
        sqlValue(court.hoopCount),
        sqlValue(court.surface),
        sqlValue(court.source),
        sqlValue(court.sourceRef),
      ].join(', ') +
      ')',
  );
  return `${header.map((line) => `-- ${line}`.trimEnd()).join('\n')}
insert into public.courts
  (name, location, lit, indoor, hoop_count, surface, status, source, source_ref)
select v.name, v.location::extensions.geography, v.lit::boolean, v.indoor::boolean,
       v.hoop_count::integer, v.surface::text, 'active', v.source, v.source_ref
  from (values
${rows.join(',\n')}
       ) as v (name, location, lit, indoor, hoop_count, surface, source, source_ref)
 -- Skip a new court within ${NEAR_M} m of a row that's already there: a seed row,
 -- a manual row, or a court from an earlier run.
 where not exists (
         select 1
           from public.courts as c
          where extensions.st_dwithin(c.location, v.location::extensions.geography, ${NEAR_M}))
on conflict (source, source_ref) do nothing;
`;
}

/**
 * Deletes the courts the import adds, except courts 1-6, manual edits, and any
 * court a row in another table points at. The foreign keys to courts are read
 * from the database when it runs, so a table added by a later migration is
 * covered too. Without that, deleting a court someone picked as their home
 * court would quietly clear it (`on delete set null`).
 */
function buildRollbackSql(courts: Court[], today: string): string {
  const rows = courts.map((court) => `         (${sqlValue(court.source)}, ${sqlValue(court.sourceRef)})`);
  return `-- Undoes supabase/courts_seattle.sql (generated with it on ${today} by
-- scripts/import-courts/import-courts.mts).
--
-- Deletes the ${courts.length} courts that file adds, but keeps any of them that is in use:
-- a check-in, game, challenge, King of the Court session, home court, or any other
-- row with a foreign key to courts. Never touches courts 1-6 or manually edited rows.
--
-- Run it with: npx supabase@2.122.0 db query --linked -f supabase/courts_seattle_rollback.sql
-- Then see what's left: npx supabase@2.122.0 db query --linked "select court_id, name from public.courts where court_id > 6"
do $rollback$
declare
  fk record;
  in_use text := '';
begin
  for fk in
    select con.conrelid::regclass::text as tbl, att.attname as col
      from pg_catalog.pg_constraint as con
      join pg_catalog.pg_attribute as att
        on att.attrelid = con.conrelid and att.attnum = con.conkey[1]
     where con.contype = 'f'
       and con.confrelid = 'public.courts'::regclass
  loop
    in_use := in_use || format(
      ' and not exists (select 1 from %s as r where r.%I = c.court_id)', fk.tbl, fk.col);
  end loop;

  execute $delete$
    delete from public.courts as c
     using (values
${rows.join(',\n')}
           ) as v (source, source_ref)
     where c.source = v.source
       and c.source_ref = v.source_ref
       and c.court_id > 6
       and not c.manually_edited$delete$ || in_use;
end
$rollback$;
`;
}

function csvField(value: string | number | boolean | null): string {
  const text = value === null ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function buildCsv(courts: Court[]): string {
  const columns: [string, (court: Court) => string | number | boolean | null][] = [
    ['action', (c) => c.action],
    ['name', (c) => c.name],
    ['name_source', (c) => c.nameSource],
    ['source', (c) => c.source],
    ['source_ref', (c) => c.sourceRef],
    ['lat', (c) => c.lat],
    ['lng', (c) => c.lng],
    ['lit', (c) => c.lit],
    ['indoor', (c) => c.indoor],
    ['hoop_count', (c) => c.hoopCount],
    ['surface', (c) => c.surface],
    ['merged_refs', (c) => c.mergedRefs.join(' ')],
    ['place', (c) => c.place],
    ['note', (c) => c.note],
    ['tags', (c) => c.tags],
  ];
  const lines = [
    columns.map(([name]) => name).join(','),
    ...courts.map((court) => columns.map(([, get]) => csvField(get(court))).join(',')),
  ];
  return lines.join('\n') + '\n';
}

function byName(a: Court, b: Court): number {
  return a.name.localeCompare(b.name) || a.sourceRef.localeCompare(b.sourceRef);
}

function countBy<T>(items: T[], key: (item: T) => string): string {
  const counts = new Map<string, number>();
  for (const item of items) {
    counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
  }
  return [...counts].map(([name, count]) => `${name} ${count}`).join(', ');
}

// ---------- Main ----------

async function main(): Promise<void> {
  const useCache = process.argv.includes('--cached');
  const osmData = await load('overpass', useCache, fetchOverpass);
  const parksData = await load('parks', useCache, fetchParks);
  const existing = readExistingRows();
  const overrides = readOverrides();
  const usedOverrides = new Set<string>();

  const {pitches, privatePitches} = readOsm(osmData);
  const parksPoints = readParks(parksData);

  // A Seattle Parks point within NEAR_M of a pitch is that pitch's court.
  for (const point of parksPoints) {
    const closest = nearest(point, pitches);
    if (closest && closest.distance <= NEAR_M) {
      point.pitch = closest.item;
    }
  }

  const osmCourts = groupPitches(pitches, parksPoints).map(({members, key}) =>
    buildOsmCourt(members, key, parksPoints, existing, overrides, usedOverrides),
  );
  const parksCourts = parksPoints.map((point) => buildParksCourt(point, existing, overrides, usedOverrides));
  const privateCourts = privatePitches.map(buildPrivateCourt);
  const all = [...osmCourts, ...parksCourts, ...privateCourts];

  const toInsert = all.filter((court) => court.action === 'insert').sort(byName);
  const order: Action[] = ['insert', 'unnamed', 'skip', 'private', 'existing', 'merged'];
  const forCsv = [...all].sort((a, b) => order.indexOf(a.action) - order.indexOf(b.action) || byName(a, b));

  // Checks before writing anything.
  const refs = new Set<string>();
  for (const court of toInsert) {
    const key = `${court.source} ${court.sourceRef}`;
    if (refs.has(key) || !court.name || GENERIC_NAME.test(court.name)) {
      throw new Error(`Bad court: ${JSON.stringify(court)}`);
    }
    refs.add(key);
  }

  const today = new Date().toISOString().slice(0, 10);
  const header = [
    'Seattle basketball courts from OpenStreetMap and Seattle Parks.',
    `Generated ${today} by scripts/import-courts/import-courts.mts. Don't edit this file;`,
    'fix names in scripts/import-courts/name-overrides.json and run the script again.',
    '',
    `OpenStreetMap data as of ${osmData.osm3s?.timestamp_osm_base ?? 'unknown'}: ${pitches.length + privatePitches.length} pitches.`,
    `Seattle Parks Basketball Court Points: ${parksPoints.length} points.`,
    `${toInsert.length} new courts (${countBy(toInsert, (c) => c.source)}).`,
    '',
    'Run it with: npx supabase@2.122.0 db query --linked -f supabase/courts_seattle.sql',
    'It is one statement (`db query` takes only one), so either every court goes in or none do.',
    'Safe to run again: it never changes an existing row, and skips any court',
    `that has the same (source, source_ref) as an existing row or is within ${NEAR_M} m of one.`,
    'To undo it: supabase/courts_seattle_rollback.sql',
    '',
  ];
  writeFileSync(SQL_FILE, buildSql(toInsert, header));
  writeFileSync(ROLLBACK_FILE, buildRollbackSql(toInsert, today));
  writeFileSync(CSV_FILE, buildCsv(forCsv));

  console.log(`\nWrote ${SQL_FILE}\nWrote ${ROLLBACK_FILE}\nWrote ${CSV_FILE}\n`);
  console.log(
    `OpenStreetMap: ${pitches.length + privatePitches.length} pitches, ` +
      `${privatePitches.length} private, ${osmCourts.length} courts after merging.`,
  );
  console.log(`Seattle Parks: ${parksPoints.length} points (${countBy(parksCourts, (c) => c.action)}).`);
  console.log(`Existing rows from seed.sql: ${existing.length}.`);
  console.log(`\nAll candidates: ${countBy(all, (c) => c.action)}`);
  console.log(`New courts: ${toInsert.length} (names: ${countBy(toInsert, (c) => c.nameSource)})`);

  const unnamed = all.filter((court) => court.action === 'unnamed');
  if (unnamed.length > 0) {
    console.log(`\nNo name, so not imported (add to name-overrides.json):`);
    for (const court of unnamed) {
      console.log(`  ${court.sourceRef}  ${court.lat},${court.lng}  ${court.tags}`);
    }
  }
  const names = new Map<string, Court[]>();
  for (const court of toInsert) {
    names.set(court.name, [...(names.get(court.name) ?? []), court]);
  }
  for (const [name, same] of names) {
    if (same.length > 1) {
      console.log(`\nTwo new courts named "${name}": ${same.map((c) => c.sourceRef).join(', ')}`);
    }
  }
  for (let i = 0; i < toInsert.length; i++) {
    for (let j = i + 1; j < toInsert.length; j++) {
      const distance = distanceM(toInsert[i], toInsert[j]);
      if (distance <= NEAR_M) {
        console.log(
          `Close together (${Math.round(distance)} m): ${toInsert[i].name} (${toInsert[i].sourceRef}) ` +
            `and ${toInsert[j].name} (${toInsert[j].sourceRef})`,
        );
      }
    }
  }
  const unused = [...overrides.keys()].filter((ref) => !usedOverrides.has(ref));
  if (unused.length > 0) {
    console.log(`\nname-overrides.json entries that matched nothing: ${unused.join(', ')}`);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
