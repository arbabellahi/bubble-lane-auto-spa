// NWS permits commercial use without an API key. Its grid point endpoint accepts
// four decimal places; these are the coordinates on Bubble Lane's business listing.
const NWS = 'https://api.weather.gov';
const ADDISON_POINT = '41.9136,-87.9879';
const OBSERVATION_STATION = 'KORD'; // Chicago O’Hare, a nearby reporting station.
const HOUR = 3_600_000;
const CACHE_SECONDS = 3 * 60 * 60;
const CACHE_KEY = 'https://bubblelaneautospa.com/api/wash-index?source=nws-v2';

type HourlyPeriod = {startTime: string; endTime: string; shortForecast: string; probabilityOfPrecipitation?: {value?: number | null}};
type Observation = {timestamp: string; textDescription?: string; presentWeather?: {weather?: string; rawString?: string}[]};
type WashIndex = {
  condition: 'recent-snow' | 'rain-ahead' | 'dry-window';
  checkedAt: string;
  forecastUpdatedAt: string;
};

function observedSnow(report: Observation) {
  return /\bsnow(?:fall|ing)?\b/i.test(report.textDescription || '') ||
    report.presentWeather?.some(item => /^(?:snow|snow_grains|snow_pellets)$/.test(item.weather || ''));
}

export function classifyWashWindow(now: number, forecastUpdated: string, periods: HourlyPeriod[], observations: Observation[]): WashIndex | null {
  const updated = Date.parse(forecastUpdated);
  if (!Number.isFinite(updated) || updated > now + HOUR || updated < now - 24 * HOUR) return null;
  const start = now - 72 * HOUR;
  const recent = observations.filter(obs => {
    const time = Date.parse(obs.timestamp);
    return time >= start && time <= now && (obs.textDescription?.trim() || obs.presentWeather?.length);
  }).sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  // Missing reports do not establish dry conditions. Require regular observations
  // across the full interval before publishing any recommendation.
  let last = start;
  for (const obs of recent) {
    const time = Date.parse(obs.timestamp);
    if (time - last > 4 * HOUR) return null;
    last = time;
  }
  if (now - last > 4 * HOUR) return null;

  const end = now + 24 * HOUR;
  const hours = periods.filter(p => Date.parse(p.endTime) > now && Date.parse(p.startTime) < end)
    .sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime));
  let coveredUntil = now;
  for (const p of hours) {
    const from = Date.parse(p.startTime), to = Date.parse(p.endTime);
    if (from > coveredUntil || to <= from || !p.shortForecast?.trim()) return null;
    coveredUntil = Math.max(coveredUntil, to);
  }
  if (coveredUntil < end) return null;

  const result = {checkedAt: new Date(now).toISOString(), forecastUpdatedAt: new Date(updated).toISOString()};
  if (recent.some(observedSnow)) return {...result, condition: 'recent-snow'};
  if (hours.some(p => /\b(rain|drizzle|rainstorms?)\b/i.test(p.shortForecast))) return {...result, condition: 'rain-ahead'};
  // A mixed or uncertain outlook should never be promoted as a dry wash window.
  const lowPrecipitation = hours.every(p => {
    const probability = p.probabilityOfPrecipitation?.value;
    return typeof probability === 'number' && probability >= 0 && probability < 25 &&
      !/\b(?:precipitation|showers?|thunderstorms?|storms?|snow|sleet|hail|ice|flurries)\b/i.test(p.shortForecast);
  });
  return lowPrecipitation ? {...result, condition: 'dry-window'} : null;
}

type NwsGrid = {properties: {gridId: string; gridX: number; gridY: number}};
type NwsForecast = {properties: {updateTime?: string; updated: string; periods: HourlyPeriod[]}};
type NwsObservations = {features: {properties: Observation}[]};

async function readNws<T>(path: string): Promise<T> {
  const response = await fetch(NWS + path, {
    headers: {Accept: 'application/geo+json', 'User-Agent': 'Bubble Lane Auto Spa (info@bubblelaneautospa.com)'},
    redirect: 'manual', signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) throw new Error('Weather data unavailable');
  return response.json() as Promise<T>;
}

async function hourlyForecast() {
  const point = (await readNws<NwsGrid>('/points/' + ADDISON_POINT)).properties;
  if (point?.gridId !== 'LOT' || ![point.gridX, point.gridY].every(n => Number.isInteger(n) && n >= 0 && n <= 999)) {
    throw new Error('Unknown Addison forecast grid');
  }
  // Construct all URLs locally from validated fields. Never follow upstream links.
  return (await readNws<NwsForecast>(`/gridpoints/LOT/${point.gridX},${point.gridY}/forecast/hourly`)).properties;
}

async function dailyReports(start: number, end: number): Promise<Observation[]> {
  const query = new URLSearchParams({start: new Date(start).toISOString(), end: new Date(end).toISOString(), limit: '500'});
  const collection = await readNws<NwsObservations>(`/stations/${OBSERVATION_STATION}/observations?${query}`);
  // NWS includes a continuation cursor even for an entire day with fewer than
  // 500 reports. The classifier checks actual timestamp coverage across all days.
  if (!Array.isArray(collection.features)) throw new Error('Invalid observations');
  return collection.features.map(f => f.properties);
}

export async function washIndexResponse(): Promise<Response> {
  const cache = (globalThis.caches as CacheStorage & {default?: Cache} | undefined)?.default;
  const key = new Request(CACHE_KEY);
  if (cache) {
    const saved = await cache.match(key).catch(() => undefined);
    if (saved) return saved;
  }
  const now = Date.now();
  let result: WashIndex | null = null;
  try {
    const [forecast, ...days] = await Promise.all([
      hourlyForecast(), ...[3, 2, 1].map(day => dailyReports(now - day * 24 * HOUR, now - (day - 1) * 24 * HOUR)),
    ]);
    result = classifyWashWindow(now, forecast.updateTime ?? forecast.updated, forecast.periods, days.flat());
  } catch {
    // No fallback forecasts or conditions. A transient outage simply hides the strip.
  }
  const headers = {'Cache-Control': `public, max-age=${result ? CACHE_SECONDS : 300}`, 'X-Content-Type-Options': 'nosniff'};
  const response = result ? Response.json(result, {headers}) : new Response(null, {status: 204, headers});
  if (cache) await cache.put(key, response.clone()).catch(() => undefined);
  return response;
}
