import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyWashWindow, washIndexResponse} from '../server/wash-index.ts';

const HOUR = 3_600_000;
const now = Date.parse('2026-11-30T05:30:00Z'); // 11:30 p.m. local the previous day.
const time = offset => new Date(now + offset * HOUR).toISOString();
const forecast = () => Array.from({length: 26}, (_, i) => ({
  startTime: time(i - 0.5), endTime: time(i + 0.5), shortForecast: 'Partly Cloudy', probabilityOfPrecipitation: {value: 10},
}));
const observations = () => Array.from({length: 72}, (_, i) => ({timestamp: time(-i - 0.25), textDescription: 'Fair'}));
const read = (hours, reports, updated = time(-2)) => classifyWashWindow(now, updated, hours, reports)?.condition;

test('snow reports use the preceding rolling 72 hours and take priority over rain', () => {
  const hours = forecast(), reports = observations();
  hours[17].shortForecast = 'Chance Light Rain';
  reports[71].presentWeather = [{weather: 'snow'}];
  assert.equal(read(hours, reports), 'recent-snow');
  reports[71].timestamp = time(-72.01);
  assert.equal(read(hours, reports), 'rain-ahead');
  reports[0].textDescription = 'Light Snow';
  assert.equal(read(hours, reports), 'recent-snow');
});

test('looks forward 24 hours across midnight, excluding older and later rain', () => {
  const hours = forecast();
  hours[25].shortForecast = 'Rain Showers';
  hours.unshift({...hours[0], startTime: time(-1.5), endTime: time(-0.5), shortForecast: 'Rain'});
  assert.equal(read(hours, observations()), 'dry-window');
  hours[25].shortForecast = 'Light Drizzle';
  assert.equal(read(hours, observations()), 'rain-ahead');
});

test('missing samples, stale forecasts, winter precipitation or an unknown probability cannot imply good wash conditions', () => {
  const hours = forecast(), reports = observations();
  assert.equal(read(hours, reports.slice(10)), undefined);
  assert.equal(read(hours, reports.filter((_, i) => i < 15 || i > 30)), undefined);
  assert.equal(read(hours.slice(2), reports), undefined);
  assert.equal(read(hours.filter((_,i) => i !== 7), reports), undefined);
  assert.equal(read(hours, reports, time(-28)), undefined);
  hours[2].shortForecast = 'Chance Snow Showers';
  assert.equal(read(hours, reports), undefined);
  hours[2].shortForecast = 'Cloudy';
  hours[2].probabilityOfPrecipitation.value = null;
  assert.equal(read(hours, reports), undefined);
});

test('full-day observations with NWS continuation cursors are usable and share one three-hour cache key', async t => {
  t.mock.method(Date, 'now', () => now);
  const calls = [];
  const upstream = t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input);
    calls.push(url);
    assert.equal(url.origin, 'https://api.weather.gov');
    assert.equal(options.redirect, 'manual');
    assert.equal(options.headers.Authorization, undefined);
    if (url.pathname.includes('/points/')) return Response.json({properties: {gridId: 'LOT', gridX: 65, gridY: 77, forecastHourly: 'https://example.org/untrusted'}});
    if (url.pathname.includes('/gridpoints/')) return Response.json({properties: {updateTime: time(-1), periods: forecast()}});
    const start = Date.parse(url.searchParams.get('start')), end = Date.parse(url.searchParams.get('end'));
    assert.equal(end-start, 24*HOUR);
    return Response.json({
      features: observations().filter(r=>Date.parse(r.timestamp)>=start && Date.parse(r.timestamp)<=end).map(properties=>({properties})),
      pagination: {next: 'https://api.weather.gov/stations/KORD/observations?cursor=next'},
    });
  });
  let saved;
  const cache = {async match(r){ assert.equal(r.url, 'https://bubblelaneautospa.com/api/wash-index?source=nws-v2'); return saved?.clone(); }, async put(_key, value){ saved=value; }};
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  Object.defineProperty(globalThis, 'caches', {configurable: true, value: {default: cache}});
  t.after(()=>previous ? Object.defineProperty(globalThis, 'caches', previous) : delete globalThis.caches);
  const response = await washIndexResponse();
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control'), /max-age=10800/);
  assert.equal((await response.json()).condition, 'dry-window');
  assert.ok(calls.some(u=>u.pathname==='/points/41.9136,-87.9879'));
  assert.equal(calls.filter(u=>u.pathname==='/stations/KORD/observations').length, 3);
  assert.ok(calls.some(u=>u.pathname==='/gridpoints/LOT/65,77/forecast/hourly'));
  assert.equal((await washIndexResponse()).status,200);
  assert.equal(upstream.mock.callCount(), 5);
});

test('upstream failures or invalid grid IDs leave the recommendation hidden', async t => {
  const calls = [];
  t.mock.method(globalThis,'fetch', async input => {
    calls.push(input);
    if (input.includes('/points/')) return Response.json({properties: {gridId:'EVIL',gridX:1,gridY:2,forecastHourly:'http://internal/'}});
    return new Response(null, {status:503});
  });
  const response = await washIndexResponse();
  assert.equal(response.status,204);
  assert.equal(await response.text(),'');
  assert.match(response.headers.get('cache-control'),/max-age=300/);
  assert(calls.every(url => new URL(url).origin === 'https://api.weather.gov'));
  assert(!calls.some(url => url.includes('/gridpoints/')));
});
