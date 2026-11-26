import fs from 'node:fs';
import path from 'node:path';
import type { TrafficStats } from '../lib/types.ts';

const trafficFile = path.resolve('data', 'traffic.json');
const dayMs = 24 * 60 * 60 * 1000;
const shanghaiOffsetMs = 8 * 60 * 60 * 1000;

interface TrafficData {
  total: number;
  daily: Record<string, number>;
  articles: Record<string, number>;
}

function readTraffic(): TrafficData {
  try {
    return JSON.parse(fs.readFileSync(trafficFile, 'utf8')) as TrafficData;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return { total: 0, daily: {}, articles: {} };
  }
}

function dateKey(timestamp: number, daysAgo = 0): string {
  return new Date(timestamp + shanghaiOffsetMs - daysAgo * dayMs).toISOString().slice(0, 10);
}

export function recordPageView(articleId?: string, now = Date.now()): void {
  const traffic = readTraffic();
  const today = dateKey(now);
  traffic.total++;
  traffic.daily[today] = (traffic.daily[today] ?? 0) + 1;
  if (articleId) traffic.articles[articleId] = (traffic.articles[articleId] ?? 0) + 1;

  const windowStart = dateKey(now, 6);
  for (const day of Object.keys(traffic.daily)) {
    if (day < windowStart) delete traffic.daily[day];
  }

  const temp = `${trafficFile}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(traffic));
  fs.renameSync(temp, trafficFile);
}

export function getTrafficStats(now = Date.now()): TrafficStats {
  const traffic = readTraffic();
  const today = traffic.daily[dateKey(now)] ?? 0;
  const last7Days = Array.from({ length: 7 }, (_, index) => traffic.daily[dateKey(now, index)] ?? 0)
    .reduce((sum, count) => sum + count, 0);
  return { today, last7Days, total: traffic.total, articles: traffic.articles };
}
