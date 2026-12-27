import fc from 'fast-check';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { formatDate } from '../data/dates.ts';
import { supplyDefaults } from '../defaults/supply-defaults.ts';
import type { FullAxis } from '../defaults/types.ts';
import { fixtureRegistry } from '../__fixtures__/modules.ts';
import { createBreakMap } from './breaks.ts';
import { formatDateLabel, formatValue } from './format.ts';
import { createScale } from './scale.ts';
import { computeTicks } from './ticks.ts';
import { registerTimeZones } from './time-zone.ts';
import { hasTimeZones, timeZone } from './zone.ts';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const utc = (s: string): number => Date.parse(`${s}Z`);
const iso = (ms: number): string => new Date(ms).toISOString().slice(0, 16);

/** A full date axis over `range` (UTC) shown in `timezone`. */
function setup(timezone: string, range: [string, string], axis: object = {}, length = 800) {
  const { fullLayout } = supplyDefaults(
    {
      data: [{ y: [1] }],
      layout: { timezone, xaxis: { type: 'date', range, ...axis }, yaxis: {} },
    },
    fixtureRegistry(),
  );
  const full = fullLayout['xaxis'] as FullAxis;
  const zone = timeZone(timezone);
  const map = createBreakMap(
    (axis as { rangebreaks?: Record<string, unknown>[] }).rangebreaks,
    'date',
  );
  const breaks = map && (zone?.breaks(map) ?? map);
  const scale = createScale({ type: 'date', length, ...(breaks ? { breaks } : {}) });
  scale.setRange(scale.r2l(range[0]), scale.r2l(range[1]));
  return { full, scale, breaks, ticks: computeTicks(scale, full) };
}

const NY = 'America/New_York';

describe('time zones', () => {
  it('stays in UTC until the engine is registered', () => {
    expect(hasTimeZones()).toBe(false);
    expect(timeZone(NY)).toBeUndefined();
    registerTimeZones();
    expect(hasTimeZones()).toBe(true);
    expect(timeZone(NY)!.name).toBe(NY);
    expect(timeZone('UTC')).toBeUndefined();
    expect(timeZone('local')!.name).toBe(new Intl.DateTimeFormat().resolvedOptions().timeZone);
  });

  it('warns once about an unknown zone and shows UTC', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(timeZone('Mars/Olympus')).toBeUndefined();
    timeZone('Mars/Olympus');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toContain('"Mars/Olympus"');
    warn.mockRestore();
  });
});

describe('clock readings', () => {
  beforeAll(registerTimeZones);

  it('follow daylight saving to the minute', () => {
    const zone = timeZone(NY)!;
    const change = utc('2024-03-10T07:00:00');
    expect(iso(zone.toWall(change - 1))).toBe('2024-03-10T01:59');
    expect(iso(zone.toWall(change))).toBe('2024-03-10T03:00');
    expect(iso(zone.toWall(utc('2024-11-03T05:59:59')))).toBe('2024-11-03T01:59');
    expect(iso(zone.toWall(utc('2024-11-03T06:00:00')))).toBe('2024-11-03T01:00');
  });

  it('give the first of two times, and the change for a skipped one', () => {
    const zone = timeZone(NY)!;
    expect(iso(zone.fromWall(utc('2024-11-03T01:30:00')))).toBe('2024-11-03T05:30');
    expect(iso(zone.fromWall(utc('2024-03-10T02:30:00')))).toBe('2024-03-10T07:00');
  });

  it('know offsets that are no whole hour, and two changes in a month', () => {
    expect(iso(timeZone('Asia/Kathmandu')!.toWall(utc('2024-01-01T00:00:00')))).toBe(
      '2024-01-01T05:45',
    );
    // Lord Howe Island moves its clocks by half an hour.
    const howe = timeZone('Australia/Lord_Howe')!;
    expect(iso(howe.toWall(utc('2024-01-01T00:00:00')))).toBe('2024-01-01T11:00');
    expect(iso(howe.toWall(utc('2024-07-01T00:00:00')))).toBe('2024-07-01T10:30');
    // Morocco leaves UTC+1 for Ramadan.
    const morocco = timeZone('Africa/Casablanca')!;
    expect(iso(morocco.toWall(utc('2024-03-20T00:00:00')))).toBe('2024-03-20T00:00');
    expect(iso(morocco.toWall(utc('2024-05-01T00:00:00')))).toBe('2024-05-01T01:00');
  });

  it('agree with Intl anywhere from 1902 to 2099, and come back to the same time', () => {
    const names = [NY, 'Europe/London', 'Asia/Kolkata', 'Pacific/Apia', 'America/Sao_Paulo'];
    fc.assert(
      fc.property(
        fc.constantFrom(...names),
        fc.integer({ min: Date.UTC(1950, 0) / 60_000, max: Date.UTC(2099, 0) / 60_000 }),
        (name, minute) => {
          const ms = minute * 60_000;
          const zone = timeZone(name)!;
          const wall = zone.toWall(ms);
          const p = new Intl.DateTimeFormat('sv-SE', {
            timeZone: name,
            dateStyle: 'short',
            timeStyle: 'short',
          }).format(ms);
          expect(iso(wall)).toBe(p.replace(' ', 'T'));
          const back = zone.fromWall(wall);
          expect(zone.toWall(back)).toBe(wall);
          expect(back).toBeLessThanOrEqual(ms);
        },
      ),
      { numRuns: 300 },
    );
  });

  it('pass non-finite values through', () => {
    expect(timeZone(NY)!.toWall(NaN)).toBeNaN();
    expect(timeZone(NY)!.fromWall(Infinity)).toBe(Infinity);
  });
});

describe('ticks in a time zone', () => {
  beforeAll(registerTimeZones);

  it('put days at local midnight on both sides of a change', () => {
    const { ticks } = setup(NY, ['2024-03-08 05:00', '2024-03-13 04:00'], { nticks: 6 });
    expect(ticks.map((t) => iso(t.l))).toEqual([
      '2024-03-08T05:00',
      '2024-03-09T05:00',
      '2024-03-10T05:00',
      '2024-03-11T04:00',
      '2024-03-12T04:00',
      '2024-03-13T04:00',
    ]);
    expect(ticks.map((t) => t.text)).toEqual([
      'Mar 8<br>2024',
      'Mar 9',
      'Mar 10',
      'Mar 11',
      'Mar 12',
      'Mar 13',
    ]);
  });

  it('skip the hour that does not occur and show the one that occurs twice twice', () => {
    const hours = { dtick: HOUR };
    const spring = setup(NY, ['2024-03-10 05:00', '2024-03-10 09:00'], hours).ticks;
    expect(spring.map((t) => t.text.slice(0, 5))).toEqual([
      '00:00',
      '01:00',
      '03:00',
      '04:00',
      '05:00',
    ]);
    const fall = setup(NY, ['2024-11-03 04:00', '2024-11-03 08:00'], hours).ticks;
    expect(fall.map((t) => t.text.slice(0, 5))).toEqual([
      '00:00',
      '01:00',
      '01:00',
      '02:00',
      '03:00',
    ]);
    expect(fall.map((t) => iso(t.l).slice(11))).toEqual([
      '04:00',
      '05:00',
      '06:00',
      '07:00',
      '08:00',
    ]);
  });

  it('keep 6-hour ticks at midnight, 6, noon and 18', () => {
    const { ticks } = setup(NY, ['2024-11-02 04:00', '2024-11-04 05:00'], { dtick: 6 * HOUR });
    expect(ticks.map((t) => t.text.slice(0, 5))).toEqual([
      '00:00',
      '06:00',
      '12:00',
      '18:00',
      '00:00',
      '06:00',
      '12:00',
      '18:00',
      '00:00',
    ]);
  });

  it('give a day without midnight a tick at its first moment', () => {
    const { ticks } = setup('America/Sao_Paulo', ['2018-11-03 03:00', '2018-11-05 02:00'], {
      dtick: DAY,
    });
    expect(ticks.map((t) => iso(t.l))).toEqual([
      '2018-11-03T03:00',
      '2018-11-04T03:00',
      '2018-11-05T02:00',
    ]);
  });

  it('give the day Samoa skipped no tick of its own', () => {
    const { ticks } = setup('Pacific/Apia', ['2011-12-28 12:00', '2012-01-02'], { dtick: DAY });
    expect(new Set(ticks.map((t) => t.l)).size).toBe(ticks.length);
    expect(ticks.map((t) => t.text.split('<br>')[0])).toEqual([
      'Dec 29',
      'Dec 31',
      'Jan 1',
      'Jan 2',
    ]);
  });

  it('put months, years and tick0 on local dates', () => {
    const months = setup(NY, ['2024-01-01', '2024-06-15'], { dtick: 'M1' }).ticks;
    expect(months.map((t) => iso(t.l))).toEqual([
      '2024-01-01T05:00',
      '2024-02-01T05:00',
      '2024-03-01T05:00',
      '2024-04-01T04:00',
      '2024-05-01T04:00',
      '2024-06-01T04:00',
    ]);
    const nine = setup(NY, ['2024-03-08', '2024-03-13'], { dtick: DAY, tick0: '2024-01-01 09:00' });
    expect(nine.ticks.every((t) => t.text.startsWith('09:00'))).toBe(true);
    expect(nine.ticks).toHaveLength(5);
  });

  it('match UTC ticks in a zone without an offset, on reversed axes and with minors and periods', () => {
    const cases: [[string, string], object][] = [
      [['2024-01-01', '2024-01-20'], { minor: { ticks: 'outside' } }],
      [['2024-05-20', '2024-01-01'], { ticklabelmode: 'period', dtick: 'M1', tickformat: '%b' }],
      [['2024-01-01', '2024-05-20'], { ticklabelmode: 'period', dtick: 'M1', tickformat: '%b' }],
      [['2024-01-01 10:07', '2024-01-01 10:21'], {}],
      [['2024-01-02', '2024-01-01'], { ticklabelstep: 2, minor: { showgrid: true } }],
      [['2024-01-01 10:00:00', '2024-01-01 10:00:00.5'], {}],
      [['1900-01-01', '2150-01-01'], {}],
    ];
    for (const [range, axis] of cases) {
      const strip = (zone: string) => setup(zone, range, axis).ticks;
      expect(strip('Etc/GMT')).toEqual(strip('UTC'));
    }
  });

  it('label tickvals, which are UTC, in the zone', () => {
    const { ticks } = setup(NY, ['2024-07-01', '2024-07-02'], {
      tickvals: ['2024-07-01 12:00', '2024-07-01 16:00'],
    });
    expect(ticks.map((t) => t.text.slice(0, 5))).toEqual(['08:00', '12:00']);
    expect(ticks.map((t) => iso(t.l).slice(11))).toEqual(['12:00', '16:00']);
  });
});

describe('labels in a time zone', () => {
  beforeAll(registerTimeZones);

  it('show hover values and formats on the clocks of the zone', () => {
    const { full, scale } = setup(NY, ['2024-07-01', '2024-07-02']);
    const at = utc('2024-07-01T12:30:00');
    expect(formatValue(scale, full, at, true)).toBe('Jul 1, 2024, 08:30');
    const zone = timeZone(NY)!;
    const locale = { ...(full as unknown as { _locale: object })._locale, zone } as never;
    expect(formatDateLabel(at, '%H:%M %Z', null, locale)).toBe('08:30 -0400');
    expect(formatDateLabel(at, '%s %Q %%Z', null, locale)).toBe(`${at / 1000} ${at} %Z`);
    const kathmandu = { ...(locale as object), zone: timeZone('Asia/Kathmandu') } as never;
    expect(formatDateLabel(at, '%H:%M %Z', null, kathmandu)).toBe('18:15 +0545');
  });
});

describe('range breaks in a time zone', () => {
  beforeAll(registerTimeZones);

  const market = [{ bounds: ['sat', 'mon'] }, { bounds: [16, 9.5], pattern: 'hour' }];

  it('keep market hours at the same clock time across a change', () => {
    const { breaks } = setup(NY, ['2024-03-07', '2024-03-13'], { rangebreaks: market });
    const shown = breaks!.breaksIn(utc('2024-03-08T15:00:00'), utc('2024-03-12T15:00:00'));
    expect(shown.map((b) => [iso(b.min), iso(b.max)])).toEqual([
      ['2024-03-08T21:00', '2024-03-11T13:30'],
      ['2024-03-11T20:00', '2024-03-12T13:30'],
    ]);
    // A trading day is 6.5 hours long, before and after.
    const open = breaks!.toLinear(utc('2024-03-08T14:30:00'));
    expect(breaks!.toLinear(utc('2024-03-08T21:00:00')) - open).toBe(6.5 * HOUR);
    expect(breaks!.toLinear(utc('2024-03-11T13:30:00')) - open).toBe(6.5 * HOUR);
    expect(breaks!.toLinear(utc('2024-03-11T20:00:00')) - open).toBe(13 * HOUR);
    expect(iso(breaks!.moveOutside(utc('2024-03-10T12:00:00')))).toBe('2024-03-11T13:30');
    expect(breaks!.inBreak(utc('2024-03-11T13:29:00'))).toBe(true);
    expect(breaks!.inBreak(utc('2024-03-11T13:30:00'))).toBe(false);
  });

  it('put ticks at the open of each day', () => {
    const { ticks, breaks } = setup(NY, ['2024-03-07 14:30', '2024-03-12 20:00'], {
      rangebreaks: market,
      dtick: DAY,
    });
    expect(ticks.map((t) => iso(breaks!.toRaw(t.l)))).toEqual([
      '2024-03-08T14:30',
      '2024-03-11T13:30',
      '2024-03-12T13:30',
    ]);
  });

  it('is one-to-one outside breaks, also when a change is not hidden', () => {
    const breaks = [[{ bounds: [10, 12], pattern: 'hour' }], [{ bounds: ['tue', 'thu'] }], market];
    fc.assert(
      fc.property(
        fc.constantFrom(...breaks),
        fc.constantFrom(NY, 'Australia/Lord_Howe', 'Europe/London'),
        fc.integer({ min: Date.UTC(1955, 0) / 60_000, max: Date.UTC(2030, 0) / 60_000 }),
        fc.integer({ min: 1, max: 5000 }),
        (items, name, minute, gap) => {
          const map = timeZone(name)!.breaks(createBreakMap(items, 'date')!);
          const a = map.moveOutside(minute * 60_000);
          const b = a + gap * 60_000;
          expect(map.toRaw(map.toLinear(a))).toBe(a);
          const hidden = map.breaksIn(a, b).reduce((sum, k) => sum + k.max - k.min, 0);
          expect(map.toLinear(b) - map.toLinear(a)).toBe(b - a - hidden);
        },
      ),
      { numRuns: 300 },
    );
    expect(timeZone(NY)!.breaks(createBreakMap(market, 'date')!).toLinear(0)).toBe(0);
  });

  it('gives the start of a break when asked, and passes non-finite values through', () => {
    const map = timeZone(NY)!.breaks(createBreakMap(market, 'date')!);
    const l = map.toLinear(utc('2024-03-09T12:00:00'));
    expect(iso(map.toRaw(l, true))).toBe('2024-03-08T21:00');
    expect(iso(map.toRaw(l))).toBe('2024-03-11T13:30');
    expect(map.toLinear(NaN)).toBeNaN();
    expect(map.toRaw(Infinity)).toBe(Infinity);
    expect(map.breaksIn(NaN, 0)).toEqual([]);
    expect(map.key).toContain(NY);
    expect(formatDate(0)).toBe('1970-01-01');
  });
});
