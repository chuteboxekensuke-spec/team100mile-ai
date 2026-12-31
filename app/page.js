'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { createClient } from '@supabase/supabase-js';

const GAS_URL = process.env.NEXT_PUBLIC_GAS_URL || '';
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

const supabase =
  SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

const STORAGE_KEYS = {
  geminiKey: 'team100mile_gemini_key',
  intervalsAthleteId: 'team100mile_intervals_athlete_id',
  intervalsApiKey: 'team100mile_intervals_api_key',
  theme: 'team100mile_theme',
  mode: 'team100mile_mode',
  history: 'team100mile_chat_history',
  loadSeries: 'team100mile_load_series',
  periodStats: 'team100mile_period_stats',
};

const TABS = [
  { id: 'coach', label: 'コーチ', desc: '相談・ブリーフィング' },
  { id: 'log', label: 'ログ解析', desc: 'GPX/TCX/CSV・地図・比較' },
  { id: 'condition', label: 'コンディション', desc: 'CTL/ATL/TSB・週/月累計' },
  { id: 'race', label: 'レース戦略', desc: '逆算・通過計画・補給' },
];

const SAMPLE_LOAD_SERIES = [
  { day: 'D-6', ctl: 68, atl: 74, tsb: -6 },
  { day: 'D-5', ctl: 68, atl: 71, tsb: -3 },
  { day: 'D-4', ctl: 69, atl: 79, tsb: -10 },
  { day: 'D-3', ctl: 69, atl: 75, tsb: -6 },
  { day: 'D-2', ctl: 70, atl: 72, tsb: -2 },
  { day: 'D-1', ctl: 70, atl: 68, tsb: 2 },
  { day: 'Today', ctl: 71, atl: 66, tsb: 5 },
];

const WELCOME_REPORT = {
  id: 'welcome',
  tab: 'coach',
  title: 'Coach Briefing',
  meta: 'Ready',
  query: '',
  text: 'T100M へようこそ。右上の「設定」から Gemini API キーを登録してください。Intervals.icu の Athlete ID と API キーも入れると、今週・今月の累積距離/標高/Load とコンディションを踏まえたブリーフィングを作成します。',
  isError: false,
};

const THEMES = {
  light: {
    bg: '#f4f7f9',
    card: '#ffffff',
    subBg: '#f8fafc',
    border: '#e2e8f0',
    text: '#0f172a',
    muted: '#64748b',
    accent: '#0d9488',
    accentText: '#ffffff',
    inputBg: '#ffffff',
    shadow: '0 2px 10px rgba(15, 23, 42, 0.05)',
    badgeOkBg: 'rgba(13, 148, 136, 0.1)',
    badgeOkText: '#0f766e',
    badgeOkBorder: 'rgba(13, 148, 136, 0.3)',
    badgeOffBg: '#f1f5f9',
    badgeOffText: '#64748b',
    badgeOffBorder: '#cbd5e1',
    errorBg: '#fef2f2',
    errorBorder: '#fecaca',
    errorText: '#991b1b',
    ctl: '#0d9488',
    atl: '#f59e0b',
    tsb: '#2563eb',
    hr: '#e11d48',
    pace: '#2563eb',
    power: '#d97706',
    alt: '#059669',
  },
  dark: {
    bg: '#070b14',
    card: '#0f172a',
    subBg: '#020617',
    border: '#1e293b',
    text: '#e2e8f0',
    muted: '#94a3b8',
    accent: '#22d3ee',
    accentText: '#020617',
    inputBg: '#020617',
    shadow: 'none',
    badgeOkBg: 'rgba(16, 185, 129, 0.15)',
    badgeOkText: '#6ee7b7',
    badgeOkBorder: 'rgba(16, 185, 129, 0.4)',
    badgeOffBg: '#1e293b',
    badgeOffText: '#94a3b8',
    badgeOffBorder: '#334155',
    errorBg: 'rgba(69, 10, 10, 0.35)',
    errorBorder: 'rgba(244, 63, 94, 0.45)',
    errorText: '#fecdd3',
    ctl: '#2dd4bf',
    atl: '#fbbf24',
    tsb: '#60a5fa',
    hr: '#fb7185',
    pace: '#60a5fa',
    power: '#fbbf24',
    alt: '#34d399',
  },
};

function formatDuration(sec) {
  if (!sec || sec <= 0) return '-';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.round(sec % 60);
  return h > 0 ? `${h}h${String(m).padStart(2, '0')}m` : `${m}m${String(s).padStart(2, '0')}s`;
}

function formatPaceSec(secPerKm) {
  if (!secPerKm || !Number.isFinite(secPerKm) || secPerKm <= 0) return '-';
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60);
  return `${m}:${String(s).padStart(2, '0')}/km`;
}

function getTagText(parent, localName) {
  if (!parent) return '';
  const direct = parent.getElementsByTagName(localName);
  if (direct && direct.length > 0) return direct[0].textContent || '';
  const all = parent.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    if (all[i].localName === localName) return all[i].textContent || '';
  }
  return '';
}

function haversineM(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function downsample(arr, maxPoints = 220) {
  if (!Array.isArray(arr) || arr.length <= maxPoints) return arr || [];
  const step = Math.ceil(arr.length / maxPoints);
  return arr.filter((_, i) => i % step === 0 || i === arr.length - 1);
}

function parseTcxFull(rawText, fileName) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawText, 'application/xml');
  const hasParserError = doc.getElementsByTagName('parsererror').length > 0;

  const activityEl = doc.getElementsByTagName('Activity')[0] || null;
  const sport = activityEl ? activityEl.getAttribute('Sport') || 'Activity' : 'Activity';
  const activityId = activityEl ? getTagText(activityEl, 'Id') : '';

  const lapEls = Array.from(doc.getElementsByTagName('Lap'));
  const laps = [];
  const points = [];

  let totalTimeSec = 0;
  let totalDistM = 0;
  let totalElevGainM = 0;
  let prevAlt = null;

  lapEls.forEach((lapEl, idx) => {
    const lapTime = Number(getTagText(lapEl, 'TotalTimeSeconds')) || 0;
    const lapDist = Number(getTagText(lapEl, 'DistanceMeters')) || 0;
    const lapAvgHr = Number(getTagText(lapEl, 'AverageHeartRateBpm')) || null;
    const lapMaxHr = Number(getTagText(lapEl, 'MaximumHeartRateBpm')) || null;
    const lapStart = lapEl.getAttribute('StartTime') || '';

    const tpEls = Array.from(lapEl.getElementsByTagName('Trackpoint'));
    const lapWatts = [];
    const lapHrs = [];
    const lapCad = [];

    tpEls.forEach((tp) => {
      const time = getTagText(tp, 'Time');
      const latRaw = getTagText(tp, 'LatitudeDegrees');
      const lonRaw = getTagText(tp, 'LongitudeDegrees');
      const lat = latRaw !== '' ? Number(latRaw) : null;
      const lon = lonRaw !== '' ? Number(lonRaw) : null;
      const hr = Number(getTagText(tp, 'HeartRateBpm')) || null;
      const watts = Number(getTagText(tp, 'Watts')) || null;
      const speedRaw = getTagText(tp, 'Speed');
      const speedMps = speedRaw !== '' ? Number(speedRaw) : null;
      const cad = Number(getTagText(tp, 'RunCadence')) || Number(getTagText(tp, 'Cadence')) || null;
      const altRaw = getTagText(tp, 'AltitudeMeters');
      const alt = altRaw !== '' ? Number(altRaw) : null;
      const distRaw = getTagText(tp, 'DistanceMeters');
      const distM = distRaw !== '' ? Number(distRaw) : null;

      if (alt != null && Number.isFinite(alt)) {
        if (prevAlt != null && alt - prevAlt > 0.5) totalElevGainM += alt - prevAlt;
        prevAlt = alt;
      }

      if (hr && hr > 30) lapHrs.push(hr);
      if (watts != null && watts > 0) lapWatts.push(watts);
      if (cad && cad > 0) lapCad.push(cad);

      points.push({
        time,
        lat: Number.isFinite(lat) ? lat : null,
        lon: Number.isFinite(lon) ? lon : null,
        distKm: distM != null && Number.isFinite(distM) ? Number((distM / 1000).toFixed(3)) : null,
        hr: hr && hr > 30 ? hr : null,
        watts: watts != null && watts > 0 ? watts : null,
        paceSecKm: speedMps && speedMps > 0.4 ? Math.min(1800, Math.round(1000 / speedMps)) : null,
        alt: alt != null && Number.isFinite(alt) ? Number(alt.toFixed(1)) : null,
        cad: cad && cad > 0 ? cad : null,
      });
    });

    totalTimeSec += lapTime;
    totalDistM += lapDist;

    const avgW = lapWatts.length ? lapWatts.reduce((a, b) => a + b, 0) / lapWatts.length : null;
    const avgHr = lapAvgHr || (lapHrs.length ? lapHrs.reduce((a, b) => a + b, 0) / lapHrs.length : null);
    const avgCad = lapCad.length ? lapCad.reduce((a, b) => a + b, 0) / lapCad.length : null;
    const paceSecKm = lapDist > 0 && lapTime > 0 ? lapTime / (lapDist / 1000) : null;

    laps.push({
      lap: idx + 1,
      start: lapStart.slice(11, 19),
      distKm: Number((lapDist / 1000).toFixed(2)),
      timeSec: Math.round(lapTime),
      pace: formatPaceSec(paceSecKm),
      avgHr: avgHr ? Math.round(avgHr) : null,
      maxHr: lapMaxHr ? Math.round(lapMaxHr) : null,
      avgW: avgW ? Math.round(avgW) : null,
      avgCad: avgCad ? Math.round(avgCad) : null,
      ef: avgW && avgHr ? Number((avgW / avgHr).toFixed(2)) : null,
    });
  });

  const allHrs = points.map((p) => p.hr).filter((v) => typeof v === 'number');
  const allWatts = points.map((p) => p.watts).filter((v) => typeof v === 'number');
  const allCad = points.map((p) => p.cad).filter((v) => typeof v === 'number');

  const avgHr = allHrs.length ? allHrs.reduce((a, b) => a + b, 0) / allHrs.length : null;
  const maxHr = allHrs.length ? Math.max(...allHrs) : null;
  const avgW = allWatts.length ? allWatts.reduce((a, b) => a + b, 0) / allWatts.length : null;
  const maxW = allWatts.length ? Math.max(...allWatts) : null;
  const avgCad = allCad.length ? allCad.reduce((a, b) => a + b, 0) / allCad.length : null;

  const mid = Math.floor(points.length / 2);
  const calcEf = (arr) => {
    const pairs = arr.filter((p) => p.watts > 0 && p.hr > 30);
    if (pairs.length < 10) return null;
    const w = pairs.reduce((s, p) => s + p.watts, 0) / pairs.length;
    const h = pairs.reduce((s, p) => s + p.hr, 0) / pairs.length;
    return w / h;
  };
  const efFirst = calcEf(points.slice(0, mid));
  const efSecond = calcEf(points.slice(mid));
  const decouplingPct =
    efFirst && efSecond ? Number((((efSecond - efFirst) / efFirst) * 100).toFixed(1)) : null;

  const distKm = Number((totalDistM / 1000).toFixed(2));
  const avgPaceSecKm = totalDistM > 0 && totalTimeSec > 0 ? totalTimeSec / (totalDistM / 1000) : null;

  const coords = downsample(
    points.filter((p) => p.lat != null && p.lon != null).map((p) => [p.lat, p.lon]),
    350
  );
  const chartSeries = downsample(points, 220);

  const summary = {
    fileName,
    sport,
    activityId,
    parseError: hasParserError,
    lapCount: laps.length,
    pointCount: points.length,
    distKm,
    durationSec: Math.round(totalTimeSec),
    durationLabel: formatDuration(totalTimeSec),
    elevGainM: Math.round(totalElevGainM),
    avgPace: formatPaceSec(avgPaceSecKm),
    avgHr: avgHr ? Math.round(avgHr) : null,
    maxHr: maxHr ? Math.round(maxHr) : null,
    avgW: avgW ? Math.round(avgW) : null,
    maxW: maxW ? Math.round(maxW) : null,
    avgCad: avgCad ? Math.round(avgCad) : null,
    ef: avgW && avgHr ? Number((avgW / avgHr).toFixed(2)) : null,
    decouplingPct,
    lapsSample: laps.slice(0, 30),
  };

  const compactText = [
    `[TCX集計: ${fileName} | ${sport} | ID:${activityId || '-'}]`,
    `距離:${distKm}km / 時間:${summary.durationLabel} / 獲得標高:${summary.elevGainM}m / 平均ペース:${summary.avgPace}`,
    `HR:${summary.avgHr || '-'}avg / ${summary.maxHr || '-'}max | W:${summary.avgW || '-'}avg / ${summary.maxW || '-'}max | Cad:${summary.avgCad || '-'}`,
    `EF(W/HR):${summary.ef || '-'} | 前半→後半EF変化:${decouplingPct != null ? decouplingPct + '%' : '-'} | Lap数:${laps.length} / Trackpoint:${points.length}`,
  ].join('\n');

  return { summary, compactText, coords, chartSeries };
}

function parseGpxFull(rawText, fileName) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawText, 'application/xml');
  const trkpts = Array.from(doc.getElementsByTagName('trkpt'));

  const points = [];
  let totalDistM = 0;
  let totalElevGainM = 0;
  let prevLat = null;
  let prevLon = null;
  let prevAlt = null;
  let prevTimeMs = null;
  let firstTimeMs = null;
  let lastTimeMs = null;

  trkpts.forEach((pt) => {
    const lat = Number(pt.getAttribute('lat'));
    const lon = Number(pt.getAttribute('lon'));
    const eleRaw = getTagText(pt, 'ele');
    const alt = eleRaw !== '' ? Number(eleRaw) : null;
    const timeStr = getTagText(pt, 'time');
    const timeMs = timeStr ? Date.parse(timeStr) : null;
    const hrRaw = getTagText(pt, 'hr');
    const hr = hrRaw !== '' ? Number(hrRaw) : null;
    const cadRaw = getTagText(pt, 'cad');
    const cad = cadRaw !== '' ? Number(cadRaw) : null;

    if (prevLat != null && prevLon != null && Number.isFinite(lat) && Number.isFinite(lon)) {
      const segM = haversineM(prevLat, prevLon, lat, lon);
      totalDistM += segM;
      const dtSec = prevTimeMs && timeMs ? (timeMs - prevTimeMs) / 1000 : null;
      const speedMps = dtSec && dtSec > 0 ? segM / dtSec : null;

      if (alt != null && prevAlt != null && alt - prevAlt > 0.5) {
        totalElevGainM += alt - prevAlt;
      }

      points.push({
        time: timeStr,
        lat,
        lon,
        distKm: Number((totalDistM / 1000).toFixed(3)),
        hr: hr && hr > 30 ? hr : null,
        watts: null,
        paceSecKm: speedMps && speedMps > 0.4 ? Math.min(1800, Math.round(1000 / speedMps)) : null,
        alt: alt != null && Number.isFinite(alt) ? Number(alt.toFixed(1)) : null,
        cad: cad && cad > 0 ? cad : null,
      });
    } else if (Number.isFinite(lat) && Number.isFinite(lon)) {
      points.push({
        time: timeStr,
        lat,
        lon,
        distKm: 0,
        hr: hr && hr > 30 ? hr : null,
        watts: null,
        paceSecKm: null,
        alt: alt != null && Number.isFinite(alt) ? Number(alt.toFixed(1)) : null,
        cad: cad && cad > 0 ? cad : null,
      });
    }

    if (timeMs && !firstTimeMs) firstTimeMs = timeMs;
    if (timeMs) lastTimeMs = timeMs;
    prevLat = lat;
    prevLon = lon;
    if (alt != null && Number.isFinite(alt)) prevAlt = alt;
    if (timeMs) prevTimeMs = timeMs;
  });

  const durationSec = firstTimeMs && lastTimeMs ? Math.max(0, (lastTimeMs - firstTimeMs) / 1000) : 0;
  const distKm = Number((totalDistM / 1000).toFixed(2));
  const allHrs = points.map((p) => p.hr).filter((v) => typeof v === 'number');
  const avgHr = allHrs.length ? Math.round(allHrs.reduce((a, b) => a + b, 0) / allHrs.length) : null;
  const maxHr = allHrs.length ? Math.max(...allHrs) : null;
  const avgPaceSecKm = distKm > 0 && durationSec > 0 ? durationSec / distKm : null;

  const summary = {
    fileName,
    sport: 'GPX',
    pointCount: points.length,
    distKm,
    durationSec: Math.round(durationSec),
    durationLabel: formatDuration(durationSec),
    elevGainM: Math.round(totalElevGainM),
    avgPace: formatPaceSec(avgPaceSecKm),
    avgHr,
    maxHr,
    avgW: null,
    ef: null,
  };

  const compactText = `[GPX集計: ${fileName}] 距離:${distKm}km / 時間:${summary.durationLabel} / 獲得標高:${summary.elevGainM}m / 平均ペース:${summary.avgPace} / HR:${avgHr || '-'}avg`;

  return {
    summary,
    compactText,
    coords: downsample(points.filter((p) => p.lat != null && p.lon != null).map((p) => [p.lat, p.lon]), 350),
    chartSeries: downsample(points, 220),
  };
}

function parseCsvFull(rawText, fileName) {
  const lines = rawText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return { summary: { fileName, pointCount: 0 }, compactText: `[CSV: ${fileName}] データ行なし`, coords: [], chartSeries: [] };
  }
  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const findCol = (candidates) => headers.findIndex((h) => candidates.some((c) => h.includes(c)));

  const latIdx = findCol(['lat']);
  const lonIdx = findCol(['lon', 'lng']);
  const distIdx = findCol(['dist']);
  const hrIdx = findCol(['heart', 'hr', 'bpm']);
  const wIdx = findCol(['watt', 'power']);
  const altIdx = findCol(['alt', 'elev']);
  const speedIdx = findCol(['speed']);

  const points = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',');
    const lat = latIdx >= 0 ? Number(cols[latIdx]) : null;
    const lon = lonIdx >= 0 ? Number(cols[lonIdx]) : null;
    const rawDist = distIdx >= 0 ? Number(cols[distIdx]) : null;
    const distKm = rawDist != null && Number.isFinite(rawDist) ? (rawDist > 200 ? rawDist / 1000 : rawDist) : null;
    const hr = hrIdx >= 0 ? Number(cols[hrIdx]) : null;
    const watts = wIdx >= 0 ? Number(cols[wIdx]) : null;
    const alt = altIdx >= 0 ? Number(cols[altIdx]) : null;
    const speed = speedIdx >= 0 ? Number(cols[speedIdx]) : null;

    points.push({
      lat: Number.isFinite(lat) ? lat : null,
      lon: Number.isFinite(lon) ? lon : null,
      distKm: distKm != null ? Number(distKm.toFixed(3)) : null,
      hr: hr && hr > 30 ? hr : null,
      watts: watts && watts > 0 ? watts : null,
      alt: alt != null && Number.isFinite(alt) ? Number(alt.toFixed(1)) : null,
      paceSecKm: speed && speed > 0.4 ? Math.min(1800, Math.round(1000 / speed)) : null,
    });
  }

  const allHrs = points.map((p) => p.hr).filter((v) => typeof v === 'number');
  const allW = points.map((p) => p.watts).filter((v) => typeof v === 'number');
  const maxDist = points.reduce((m, p) => (p.distKm && p.distKm > m ? p.distKm : m), 0);

  const summary = {
    fileName,
    sport: 'CSV',
    pointCount: points.length,
    distKm: Number(maxDist.toFixed(2)),
    avgHr: allHrs.length ? Math.round(allHrs.reduce((a, b) => a + b, 0) / allHrs.length) : null,
    avgW: allW.length ? Math.round(allW.reduce((a, b) => a + b, 0) / allW.length) : null,
  };

  return {
    summary,
    compactText: `[CSV集計: ${fileName}] 行数:${points.length} / 距離:${summary.distKm}km / 平均HR:${summary.avgHr || '-'} / 平均W:${summary.avgW || '-'}`,
    coords: downsample(points.filter((p) => p.lat != null && p.lon != null).map((p) => [p.lat, p.lon]), 350),
    chartSeries: downsample(points, 220),
  };
}

function LeafletRouteMap({ coords, theme }) {
  const mapElRef = useRef(null);
  const mapInstanceRef = useRef(null);

  useEffect(() => {
    if (!mapElRef.current || !Array.isArray(coords) || coords.length < 2) return;

    if (!document.getElementById('leaflet-css-cdn')) {
      const link = document.createElement('link');
      link.id = 'leaflet-css-cdn';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    let cancelled = false;
    import('leaflet').then((mod) => {
      if (cancelled || !mapElRef.current) return;
      const L = mod.default || mod;

      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }

      const map = L.map(mapElRef.current, { scrollWheelZoom: false });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
        maxZoom: 18,
      }).addTo(map);

      const poly = L.polyline(coords, { color: theme.accent, weight: 4, opacity: 0.9 }).addTo(map);
      L.circleMarker(coords[0], { radius: 6, color: '#059669', fillColor: '#10b981', fillOpacity: 1 }).addTo(map).bindTooltip('Start');
      L.circleMarker(coords[coords.length - 1], { radius: 6, color: '#be123c', fillColor: '#f43f5e', fillOpacity: 1 }).addTo(map).bindTooltip('Goal');
      map.fitBounds(poly.getBounds(), { padding: [18, 18] });

      mapInstanceRef.current = map;
    });

    return () => {
      cancelled = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [coords, theme.accent]);

  if (!Array.isArray(coords) || coords.length < 2) {
    return (
      <div style={{ padding: 14, borderRadius: 12, border: `1px dashed ${theme.border}`, fontSize: 12, color: theme.muted, textAlign: 'center' }}>
        このログには GPS 座標が含まれていません。
      </div>
    );
  }

  return (
    <div
      ref={mapElRef}
      style={{
        width: '100%',
        height: 260,
        borderRadius: 12,
        overflow: 'hidden',
        border: `1px solid ${theme.border}`,
        zIndex: 1,
      }}
    />
  );
}

function ActivityMetricsChart({ series, theme }) {
  const [metric, setMetric] = useState('hr');
  if (!Array.isArray(series) || series.length < 2) return null;

  const metaMap = {
    hr: { label: '心拍 (bpm)', key: 'hr', color: theme.hr, invert: false },
    pace: { label: 'ペース (min/km)', key: 'paceSecKm', color: theme.pace, invert: true },
    power: { label: 'パワー (W)', key: 'watts', color: theme.power, invert: false },
    alt: { label: '標高 (m)', key: 'alt', color: theme.alt, invert: false },
  };
  const cfg = metaMap[metric];
  const valid = series
    .map((p, i) => ({ x: p.distKm != null ? p.distKm : i, y: p[cfg.key] }))
    .filter((d) => typeof d.y === 'number' && Number.isFinite(d.y));

  const width = 620;
  const height = 160;
  const padX = 36;
  const padY = 18;

  const renderGraph = () => {
    if (valid.length < 2) {
      return <div style={{ fontSize: 12, color: theme.muted, padding: '20px 0', textAlign: 'center' }}>選択した指標（{cfg.label}）のデータがありません。</div>;
    }
    const xs = valid.map((d) => d.x);
    const ys = valid.map((d) => d.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const spanX = Math.max(0.01, maxX - minX);
    const spanY = Math.max(1, maxY - minY);

    const toX = (x) => padX + ((x - minX) / spanX) * (width - padX * 2);
    const toY = (y) => {
      const ratio = (y - minY) / spanY;
      return cfg.invert ? padY + ratio * (height - padY * 2) : padY + (1 - ratio) * (height - padY * 2);
    };

    const pts = valid.map((d) => `${toX(d.x)},${toY(d.y)}`).join(' ');
    const fmt = (v) => (metric === 'pace' ? formatPaceSec(v) : Math.round(v));

    return (
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        <line x1={padX} y1={padY} x2={width - padX} y2={padY} stroke={theme.border} strokeDasharray="3 3" />
        <line x1={padX} y1={height - padY} x2={width - padX} y2={height - padY} stroke={theme.border} strokeDasharray="3 3" />
        <polyline fill="none" stroke={cfg.color} strokeWidth="2.2" points={pts} />
        <text x={4} y={padY + 4} fontSize="10" fill={theme.muted}>{fmt(cfg.invert ? minY : maxY)}</text>
        <text x={4} y={height - padY + 3} fontSize="10" fill={theme.muted}>{fmt(cfg.invert ? maxY : minY)}</text>
        <text x={padX} y={height - 2} fontSize="10" fill={theme.muted}>{minX.toFixed(1)}</text>
        <text x={width - padX} y={height - 2} textAnchor="end" fontSize="10" fill={theme.muted}>{maxX.toFixed(1)} km</text>
      </svg>
    );
  };

  return (
    <div style={{ padding: 12, borderRadius: 12, border: `1px solid ${theme.border}`, background: theme.subBg }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
        <span style={{ fontSize: 12, fontWeight: 700 }}>時系列グラフ（横軸: 距離）</span>
        <div style={{ display: 'flex', gap: 4 }}>
          {Object.entries(metaMap).map(([key, m]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMetric(key)}
              style={{
                padding: '4px 9px',
                borderRadius: 8,
                border: `1px solid ${metric === key ? m.color : theme.border}`,
                background: metric === key ? m.color : theme.card,
                color: metric === key ? '#ffffff' : theme.text,
                fontSize: 11,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {key === 'hr' ? '心拍' : key === 'pace' ? 'ペース' : key === 'power' ? 'パワー' : '標高'}
            </button>
          ))}
        </div>
      </div>
      {renderGraph()}
    </div>
  );
}

function PeriodStatsPanel({ stats, theme }) {
  const [barKey, setBarKey] = useState('distKm');
  if (!stats) {
    return (
      <div style={{ fontSize: 12, color: theme.muted, marginTop: 12, paddingTop: 12, borderTop: `1px solid ${theme.border}` }}>
        ※「分析・相談」を1回実行すると、Intervals.icu から今週・今月の累積距離 / 標高 / Load を取得して表示します。
      </div>
    );
  }

  const series = Array.isArray(stats.weeklySeries) ? stats.weeklySeries : [];
  const maxVal = Math.max(1, ...series.map((w) => Number(w[barKey]) || 0));

  return (
    <div style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${theme.border}` }}>
      <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8 }}>今週・今月の累積（Intervals.icu）</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
        {[
          { label: `今週 (${stats.weekStart.slice(5)}〜)`, s: stats.thisWeek },
          { label: `今月 (${stats.monthStart.slice(5)}〜)`, s: stats.thisMonth },
        ].map((block) => (
          <div key={block.label} style={{ padding: 10, borderRadius: 12, border: `1px solid ${theme.border}`, background: theme.subBg }}>
            <div style={{ fontSize: 10, color: theme.muted, marginBottom: 4 }}>{block.label}</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: theme.accent }}>{block.s.distKm} km</div>
            <div style={{ fontSize: 11, color: theme.text, marginTop: 2 }}>D+{block.s.elevM}m / Load {block.s.load}</div>
            <div style={{ fontSize: 10, color: theme.muted }}>{block.s.count}本 / {block.s.hours}h</div>
          </div>
        ))}
      </div>

      {series.length > 0 && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 11, color: theme.muted }}>週別推移（直近{series.length}週）</span>
            <div style={{ display: 'flex', gap: 4 }}>
              {[
                { id: 'distKm', label: '距離' },
                { id: 'elevM', label: '標高' },
                { id: 'load', label: 'Load' },
              ].map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBarKey(b.id)}
                  style={{
                    padding: '2px 7px',
                    borderRadius: 6,
                    border: `1px solid ${barKey === b.id ? theme.accent : theme.border}`,
                    background: barKey === b.id ? theme.accent : theme.subBg,
                    color: barKey === b.id ? theme.accentText : theme.muted,
                    fontSize: 10,
                    cursor: 'pointer',
                  }}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 84, paddingTop: 12 }}>
            {series.map((w) => {
              const val = Number(w[barKey]) || 0;
              const hPct = Math.max(4, Math.round((val / maxVal) * 100));
              return (
                <div key={w.week} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
                  <div style={{ fontSize: 9, color: theme.muted }}>{barKey === 'distKm' ? val.toFixed(0) : val}</div>
                  <div style={{ width: '100%', height: 52, display: 'flex', alignItems: 'flex-end' }}>
                    <div style={{ width: '100%', height: `${hPct}%`, background: theme.accent, borderRadius: '4px 4px 0 0', opacity: 0.9 }} />
                  </div>
                  <div style={{ fontSize: 9, color: theme.muted }}>{w.week}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function renderFormattedText(text, theme) {
  const lines = String(text || '').split('\n');
  const formatInline = (line) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, i) =>
      part.startsWith('**') && part.endsWith('**') ? (
        <strong key={i} style={{ color: theme.text, fontWeight: 700 }}>{part.slice(2, -2)}</strong>
      ) : (
        part
      )
    );
  };

  return lines.map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={idx} style={{ height: 8 }} />;
    if (trimmed === '---') return <hr key={idx} style={{ border: 'none', borderTop: `1px solid ${theme.border}`, margin: '12px 0' }} />;
    if (trimmed.startsWith('### ')) return <h3 key={idx} style={{ fontSize: 15, fontWeight: 700, color: theme.accent, margin: '14px 0 6px' }}>{formatInline(trimmed.slice(4))}</h3>;
    if (trimmed.startsWith('## ')) return <h2 key={idx} style={{ fontSize: 16, fontWeight: 700, color: theme.text, margin: '16px 0 6px' }}>{formatInline(trimmed.slice(3))}</h2>;
    if (trimmed.startsWith('* ') || trimmed.startsWith('- ')) {
      return (
        <div key={idx} style={{ display: 'flex', gap: 8, marginLeft: 4, marginBottom: 4 }}>
          <span style={{ color: theme.accent }}>•</span>
          <span>{formatInline(trimmed.slice(2))}</span>
        </div>
      );
    }
    return <div key={idx} style={{ marginBottom: 4 }}>{formatInline(line)}</div>;
  });
}

function LoadChart({ series, theme, isSample }) {
  const width = 360;
  const height = 148;
  const padX = 24;
  const padY = 18;
  const safeSeries = Array.isArray(series) && series.length > 0 ? series : SAMPLE_LOAD_SERIES;

  const vals = safeSeries.flatMap((d) => [d.ctl, d.atl, d.tsb].filter((v) => typeof v === 'number'));
  const minVal = Math.min(-20, ...(vals.length ? vals : [0]));
  const maxVal = Math.max(90, ...(vals.length ? vals : [100]));
  const span = Math.max(1, maxVal - minVal);

  const toX = (i) => padX + (i / Math.max(1, safeSeries.length - 1)) * (width - padX * 2);
  const toY = (v) => padY + (1 - (v - minVal) / span) * (height - padY * 2);
  const buildPoints = (key) => safeSeries.map((d, i) => `${toX(i)},${toY(d[key])}`).join(' ');
  const zeroY = toY(0);
  const latest = safeSeries[safeSeries.length - 1];

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 12 }}>
        {[
          { label: 'CTL（体力）', val: latest.ctl, color: theme.ctl },
          { label: 'ATL（疲労）', val: latest.atl, color: theme.atl },
          { label: 'TSB（調子）', val: latest.tsb, color: theme.tsb },
        ].map((item) => (
          <div key={item.label} style={{ padding: '10px 12px', borderRadius: 12, border: `1px solid ${theme.border}`, background: theme.subBg }}>
            <div style={{ fontSize: 10, color: theme.muted }}>{item.label}</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: item.color, marginTop: 2 }}>{item.val}</div>
          </div>
        ))}
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        <line x1={padX} y1={zeroY} x2={width - padX} y2={zeroY} stroke={theme.border} strokeDasharray="3 3" strokeWidth="1" />
        <polyline fill="none" stroke={theme.ctl} strokeWidth="2.4" points={buildPoints('ctl')} />
        <polyline fill="none" stroke={theme.atl} strokeWidth="2.2" points={buildPoints('atl')} />
        <polyline fill="none" stroke={theme.tsb} strokeWidth="2" points={buildPoints('tsb')} />
        {safeSeries.map((d, i) => (
          <text key={`${d.day}-${i}`} x={toX(i)} y={height - 2} textAnchor="middle" fontSize="9" fill={theme.muted}>
            {d.day}
          </text>
        ))}
      </svg>

      <div style={{ marginTop: 8, fontSize: 11, color: theme.muted, textAlign: 'right' }}>
        {isSample ? '※未取得のためサンプル表示（分析実行で実データ反映）' : '※Intervals.icu 実データ連携中'}
      </div>
    </div>
  );
}

export default function Home() {
  const [authChecking, setAuthChecking] = useState(true);
  const [session, setSession] = useState(null);
  const [authMode, setAuthMode] = useState('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authMessage, setAuthMessage] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [activeTab, setActiveTab] = useState('coach');
  const [themeMode, setThemeMode] = useState('light');
  const [mode, setMode] = useState('balanced');
  const [apiKey, setApiKey] = useState('');
  const [intervalsAthleteId, setIntervalsAthleteId] = useState('');
  const [intervalsApiKey, setIntervalsApiKey] = useState('');
  const [loadSeries, setLoadSeries] = useState([]);
  const [periodStats, setPeriodStats] = useState(null);

  const [showSettings, setShowSettings] = useState(false);
  const [input, setInput] = useState('');
  const [noteContext, setNoteContext] = useState('');
  const [raceContext, setRaceContext] = useState('');
  const [attachedLogs, setAttachedLogs] = useState([]);
  const [selectedLogId, setSelectedLogId] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState('');
  const [reports, setReports] = useState([WELCOME_REPORT]);

  const t = THEMES[themeMode];

  const loadUserData = useCallback(async (user) => {
    if (!supabase || !user) return;

    const { data: pref } = await supabase
      .from('user_preferences')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    if (pref) {
      if (pref.theme === 'light' || pref.theme === 'dark') {
        setThemeMode(pref.theme);
        localStorage.setItem(STORAGE_KEYS.theme, pref.theme);
      }
      if (pref.mode === 'balanced' || pref.mode === 'strict') {
        setMode(pref.mode);
        localStorage.setItem(STORAGE_KEYS.mode, pref.mode);
      }
      if (pref.intervals_athlete_id) {
        setIntervalsAthleteId(pref.intervals_athlete_id);
        localStorage.setItem(STORAGE_KEYS.intervalsAthleteId, pref.intervals_athlete_id);
      }
      if (pref.gemini_key) {
        setApiKey(pref.gemini_key);
        localStorage.setItem(STORAGE_KEYS.geminiKey, pref.gemini_key);
      }
      if (pref.intervals_api_key) {
        setIntervalsApiKey(pref.intervals_api_key);
        localStorage.setItem(STORAGE_KEYS.intervalsApiKey, pref.intervals_api_key);
      }
    }

    const { data: rows } = await supabase
      .from('coach_reports')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(30);

    if (Array.isArray(rows) && rows.length > 0) {
      const mapped = rows.map((r) => ({
        id: String(r.id),
        tab: r.tab || 'coach',
        title: r.title || 'Coach Briefing',
        meta: r.meta || '',
        query: r.query || '',
        text: r.text || '',
        isError: Boolean(r.is_error),
      }));
      setReports(mapped);
      localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(mapped));
    }
  }, []);

  useEffect(() => {
    const savedTheme = localStorage.getItem(STORAGE_KEYS.theme);
    if (savedTheme === 'light' || savedTheme === 'dark') setThemeMode(savedTheme);
    const savedMode = localStorage.getItem(STORAGE_KEYS.mode);
    if (savedMode === 'balanced' || savedMode === 'strict') setMode(savedMode);

    const savedGemini = localStorage.getItem(STORAGE_KEYS.geminiKey) || '';
    setApiKey(savedGemini);
    setIntervalsAthleteId(localStorage.getItem(STORAGE_KEYS.intervalsAthleteId) || '');
    setIntervalsApiKey(localStorage.getItem(STORAGE_KEYS.intervalsApiKey) || '');

    try {
      const savedHistory = JSON.parse(localStorage.getItem(STORAGE_KEYS.history) || '[]');
      if (Array.isArray(savedHistory) && savedHistory.length > 0) setReports(savedHistory);
    } catch {}
    try {
      const savedSeries = JSON.parse(localStorage.getItem(STORAGE_KEYS.loadSeries) || '[]');
      if (Array.isArray(savedSeries) && savedSeries.length > 0) setLoadSeries(savedSeries);
    } catch {}
    try {
      const savedPeriod = JSON.parse(localStorage.getItem(STORAGE_KEYS.periodStats) || 'null');
      if (savedPeriod && savedPeriod.thisWeek) setPeriodStats(savedPeriod);
    } catch {}

    if (!supabase) {
      setAuthChecking(false);
      if (!savedGemini) setShowSettings(true);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session?.user) loadUserData(data.session.user);
      setAuthChecking(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user) loadUserData(nextSession.user);
    });

    return () => listener?.subscription?.unsubscribe();
  }, [loadUserData]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    if (!supabase) {
      setAuthError('Supabase の環境変数が設定されていません。');
      return;
    }
    const email = authEmail.trim().toLowerCase();
    if (!email || !authPassword) {
      setAuthError('メールアドレスとパスワードを入力してください。');
      return;
    }

    setAuthLoading(true);
    setAuthError('');
    setAuthMessage('');

    try {
      if (authMode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email, password: authPassword });
        if (error) throw error;
        if (data.user && !data.session) {
          setAuthMessage('確認メールを送信しました。メール内のリンクをクリックしてからログインしてください。');
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password: authPassword });
        if (error) throw error;
        if (data.user) {
          const { data: allowed } = await supabase
            .from('allowed_members')
            .select('email')
            .eq('email', email)
            .maybeSingle();
          if (!allowed) {
            await supabase.auth.signOut();
            throw new Error('このメールアドレスは利用許可リスト（allowed_members）に登録されていません。');
          }
        }
      }
    } catch (err) {
      setAuthError(err.message || '認証に失敗しました。');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    if (supabase) await supabase.auth.signOut();
    setSession(null);
  };

  const syncPreferencesToDb = async (overrides = {}) => {
    if (!supabase || !session?.user) return;
    await supabase.from('user_preferences').upsert(
      {
        user_id: session.user.id,
        theme: overrides.theme ?? themeMode,
        mode: overrides.mode ?? mode,
        intervals_athlete_id: overrides.intervalsAthleteId ?? intervalsAthleteId.trim(),
        gemini_key: overrides.geminiKey ?? apiKey.trim(),
        intervals_api_key: overrides.intervalsApiKey ?? intervalsApiKey.trim(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
  };

  const persistReports = async (next, newlyCreated = null) => {
    const trimmed = next.slice(0, 30);
    setReports(trimmed);
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(trimmed));
    if (newlyCreated && supabase && session?.user) {
      await supabase.from('coach_reports').insert({
        user_id: session.user.id,
        tab: newlyCreated.tab,
        title: newlyCreated.title,
        meta: newlyCreated.meta,
        query: newlyCreated.query,
        text: newlyCreated.text,
        is_error: Boolean(newlyCreated.isError),
      });
    }
  };

  const isIntervalsLinked = Boolean(intervalsAthleteId.trim() && intervalsApiKey.trim());

  const toggleTheme = () => {
    const next = themeMode === 'light' ? 'dark' : 'light';
    setThemeMode(next);
    localStorage.setItem(STORAGE_KEYS.theme, next);
    syncPreferencesToDb({ theme: next });
  };

  const changeMode = (nextMode) => {
    setMode(nextMode);
    localStorage.setItem(STORAGE_KEYS.mode, nextMode);
    syncPreferencesToDb({ mode: nextMode });
  };

  const saveSettings = async () => {
    localStorage.setItem(STORAGE_KEYS.geminiKey, apiKey.trim());
    localStorage.setItem(STORAGE_KEYS.intervalsAthleteId, intervalsAthleteId.trim());
    localStorage.setItem(STORAGE_KEYS.intervalsApiKey, intervalsApiKey.trim());
    await syncPreferencesToDb({
      geminiKey: apiKey.trim(),
      intervalsAthleteId: intervalsAthleteId.trim(),
      intervalsApiKey: intervalsApiKey.trim(),
    });
    setShowSettings(false);
  };

  const clearIntervalsSettings = async () => {
    setIntervalsAthleteId('');
    setIntervalsApiKey('');
    setLoadSeries([]);
    setPeriodStats(null);
    localStorage.removeItem(STORAGE_KEYS.intervalsAthleteId);
    localStorage.removeItem(STORAGE_KEYS.intervalsApiKey);
    localStorage.removeItem(STORAGE_KEYS.loadSeries);
    localStorage.removeItem(STORAGE_KEYS.periodStats);
    await syncPreferencesToDb({ intervalsAthleteId: '', intervalsApiKey: '' });
  };

  const clearHistory = async () => {
    setReports([WELCOME_REPORT]);
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify([WELCOME_REPORT]));
    if (supabase && session?.user) {
      await supabase.from('coach_reports').delete().eq('user_id', session.user.id);
    }
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 1500);
    } catch {}
  };

  const handleFileAttach = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const parsedItems = [];
    for (const file of files) {
      const lower = file.name.toLowerCase();
      const raw = await file.text();
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      if (lower.endsWith('.tcx')) {
        const res = parseTcxFull(raw, file.name);
        parsedItems.push({ id, fileName: file.name, kind: 'tcx', ...res });
      } else if (lower.endsWith('.gpx')) {
        const res = parseGpxFull(raw, file.name);
        parsedItems.push({ id, fileName: file.name, kind: 'gpx', ...res });
      } else if (lower.endsWith('.csv')) {
        const res = parseCsvFull(raw, file.name);
        parsedItems.push({ id, fileName: file.name, kind: 'csv', ...res });
      } else {
        parsedItems.push({
          id,
          fileName: file.name,
          kind: 'other',
          summary: { fileName: file.name, chars: raw.length },
          compactText: `[${file.name} | ${raw.length}文字]\n` + raw.slice(0, 6000),
          coords: [],
          chartSeries: [],
        });
      }
    }

    setAttachedLogs((prev) => {
      const next = [...prev, ...parsedItems].slice(0, 6);
      if (!selectedLogId && next.length > 0) setSelectedLogId(next[next.length - 1].id);
      else if (parsedItems.length > 0) setSelectedLogId(parsedItems[0].id);
      return next;
    });
    e.target.value = '';
  };

  const removeAttachedLog = (id) => {
    setAttachedLogs((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (selectedLogId === id) setSelectedLogId(next[0]?.id || '');
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || loading) return;
    if (!apiKey.trim()) {
      setShowSettings(true);
      return;
    }
    if (!GAS_URL) {
      persistReports([{ id: String(Date.now()), tab: activeTab, title: 'Config Error', meta: 'ENV', query: trimmed, text: 'Vercelの環境変数 NEXT_PUBLIC_GAS_URL が未設定です。', isError: true }, ...reports]);
      return;
    }

    const recentHistoryText = reports
      .filter((r) => !r.isError && r.id !== 'welcome')
      .slice(0, 3)
      .reverse()
      .map((r) => `過去の質問: ${r.query}\n過去の回答要点: ${String(r.text).slice(0, 220)}`)
      .join('\n\n');

    const logBlock =
      attachedLogs.length > 0
        ? `【添付ログ集計（${attachedLogs.length}本）】\n` + attachedLogs.map((item, idx) => `--- ログ${idx + 1} ---\n${item.compactText}`).join('\n\n')
        : '';

    const extraParts = [];
    if (logBlock) extraParts.push(logBlock);
    if (activeTab === 'log' && noteContext.trim()) extraParts.push(`【添付ログ・メモ】\n${noteContext.trim()}`);
    if (activeTab === 'race' && raceContext.trim()) extraParts.push(`【レース・通過計画メモ】\n${raceContext.trim()}`);
    if (activeTab === 'coach' && noteContext.trim()) extraParts.push(`【補足メモ】\n${noteContext.trim()}`);
    if (recentHistoryText) extraParts.push(`【直近の会話文脈】\n${recentHistoryText}`);

    const combinedMessage = [trimmed, ...extraParts].join('\n\n');

    setLoading(true);
    const nowLabel = new Date().toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });

    try {
      const res = await fetch(GAS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          message: combinedMessage,
          apiKey: apiKey.trim(),
          mode,
          intervalsAthleteId: intervalsAthleteId.trim(),
          intervalsApiKey: intervalsApiKey.trim(),
          tcxSummaries: attachedLogs.map((item) => item.summary),
        }),
      });
      const data = await res.json();
      const isError = Boolean(data.error);
      const replyText = isError ? `エラー: ${data.error}` : data.reply || '応答が空でした。';

      if (!isError && Array.isArray(data.loadSeries) && data.loadSeries.length > 0) {
        setLoadSeries(data.loadSeries);
        localStorage.setItem(STORAGE_KEYS.loadSeries, JSON.stringify(data.loadSeries));
      }
      if (!isError && data.periodStats) {
        setPeriodStats(data.periodStats);
        localStorage.setItem(STORAGE_KEYS.periodStats, JSON.stringify(data.periodStats));
      }

      const newReport = {
        id: String(Date.now()),
        tab: activeTab,
        title:
          activeTab === 'log'
            ? attachedLogs.length >= 2 ? `Log Comparison (${attachedLogs.length})` : 'Log Analysis'
            : activeTab === 'race' ? 'Race Strategy' : mode === 'strict' ? 'Strict Briefing' : 'Coach Briefing',
        meta: nowLabel,
        query: trimmed,
        text: replyText,
        isError,
      };
      persistReports([newReport, ...reports], newReport);
      setInput('');
    } catch (err) {
      persistReports([{ id: String(Date.now()), tab: activeTab, title: 'Network Error', meta: nowLabel, query: trimmed, text: `通信エラー: ${err.message}`, isError: true }, ...reports]);
    } finally {
      setLoading(false);
    }
  };

  if (authChecking) {
    return (
      <div style={{ minHeight: '100vh', background: t.bg, color: t.muted, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'system-ui, sans-serif' }}>
        読み込み中...
      </div>
    );
  }

  if (supabase && !session) {
    return (
      <div style={{ minHeight: '100vh', background: t.bg, color: t.text, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, fontFamily: 'system-ui, -apple-system, sans-serif' }}>
        <div style={{ width: '100%', maxWidth: 400, padding: 24, borderRadius: 16, border: `1px solid ${t.border}`, background: t.card, boxShadow: t.shadow }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
            <div style={{ minWidth: 50, height: 36, padding: '0 10px', borderRadius: 10, background: 'linear-gradient(135deg, #0d9488, #06b6d4)', color: '#fff', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12 }}>T100M</div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 16 }}>Team100mile</div>
              <div style={{ fontSize: 11, color: t.muted }}>メンバー限定ログイン</div>
            </div>
          </div>

          <form onSubmit={handleAuthSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input type="email" value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} placeholder="メールアドレス" required style={{ padding: '11px 12px', borderRadius: 10, border: `1px solid ${t.border}`, background: t.inputBg, color: t.text, fontSize: 14 }} />
            <input type="password" value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} placeholder="パスワード（6文字以上）" required style={{ padding: '11px 12px', borderRadius: 10, border: `1px solid ${t.border}`, background: t.inputBg, color: t.text, fontSize: 14 }} />
            {authError && <div style={{ fontSize: 12, color: t.errorText, background: t.errorBg, border: `1px solid ${t.errorBorder}`, padding: '8px 10px', borderRadius: 8 }}>{authError}</div>}
            {authMessage && <div style={{ fontSize: 12, color: t.badgeOkText, background: t.badgeOkBg, border: `1px solid ${t.badgeOkBorder}`, padding: '8px 10px', borderRadius: 8 }}>{authMessage}</div>}
            <button type="submit" disabled={authLoading} style={{ padding: '12px', borderRadius: 10, border: 'none', background: t.accent, color: t.accentText, fontWeight: 700, fontSize: 14, cursor: 'pointer', opacity: authLoading ? 0.7 : 1 }}>
              {authLoading ? '処理中...' : authMode === 'login' ? 'ログイン' : '新規登録'}
            </button>
          </form>

          <div style={{ marginTop: 14, textAlign: 'center', fontSize: 12 }}>
            <button type="button" onClick={() => { setAuthMode((m) => (m === 'login' ? 'signup' : 'login')); setAuthError(''); setAuthMessage(''); }} style={{ background: 'none', border: 'none', color: t.accent, cursor: 'pointer', fontWeight: 600 }}>
              {authMode === 'login' ? '初回利用の方（新規登録）はこちら' : 'すでにアカウントをお持ちの方（ログイン）'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const renderQueryForm = (placeholder) => (
    <form onSubmit={handleSubmit} style={{ padding: 14, borderRadius: 16, border: `1px solid ${t.border}`, background: t.card, boxShadow: t.shadow, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
      <input type="text" value={input} onChange={(e) => setInput(e.target.value)} placeholder={placeholder} style={{ flex: '1 1 220px', minWidth: 0, padding: '12px 14px', borderRadius: 12, border: `1px solid ${t.border}`, background: t.inputBg, color: t.text, fontSize: 14 }} />
      <button type="submit" disabled={loading} style={{ padding: '12px 20px', borderRadius: 12, border: 'none', background: t.accent, color: t.accentText, fontWeight: 700, fontSize: 14, cursor: 'pointer', opacity: loading ? 0.7 : 1 }}>
        {loading ? '分析中...' : '相談する'}
      </button>
    </form>
  );

  const visibleReports = reports.filter((r) => (activeTab === 'coach' ? true : r.tab === activeTab || r.id === 'welcome'));
  const activeSeries = loadSeries.length > 0 ? loadSeries : SAMPLE_LOAD_SERIES;
  const activeLog = attachedLogs.find((item) => item.id === selectedLogId) || attachedLogs[0] || null;

  return (
    <div style={{ minHeight: '100vh', background: t.bg, color: t.text, fontFamily: 'system-ui, -apple-system, sans-serif', padding: '16px 12px' }}>
      <div style={{ maxWidth: 1080, margin: '0 auto' }}>
        <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '14px 18px', borderRadius: 16, border: `1px solid ${t.border}`, background: t.card, boxShadow: t.shadow }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ minWidth: 54, height: 38, padding: '0 10px', borderRadius: 12, background: 'linear-gradient(135deg, #0d9488, #06b6d4)', color: '#ffffff', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, letterSpacing: '0.04em' }}>T100M</div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 700, fontSize: 16 }}>Team100mile</span>
                <span style={{ fontSize: 11, padding: '2px 10px', borderRadius: 999, background: isIntervalsLinked ? t.badgeOkBg : t.badgeOffBg, color: isIntervalsLinked ? t.badgeOkText : t.badgeOffText, border: `1px solid ${isIntervalsLinked ? t.badgeOkBorder : t.badgeOffBorder}` }}>
                  {isIntervalsLinked ? `Intervals: ${intervalsAthleteId.trim()}` : '未連携'}
                </span>
              </div>
              <div style={{ fontSize: 11, color: t.muted }}>{session?.user?.email || 'Private AI Coach · Telemetry & Know-How'}</div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', borderRadius: 10, border: `1px solid ${t.border}`, overflow: 'hidden' }}>
              {[{ id: 'balanced', label: 'バランス' }, { id: 'strict', label: '厳格' }].map((m) => (
                <button key={m.id} type="button" onClick={() => changeMode(m.id)} style={{ padding: '7px 10px', border: 'none', background: mode === m.id ? t.accent : t.subBg, color: mode === m.id ? t.accentText : t.text, fontSize: 12, fontWeight: mode === m.id ? 700 : 500, cursor: 'pointer' }}>
                  {m.label}
                </button>
              ))}
            </div>
            <button type="button" onClick={toggleTheme} style={{ padding: '7px 11px', borderRadius: 10, border: `1px solid ${t.border}`, background: t.subBg, color: t.text, fontSize: 12, cursor: 'pointer' }}>{themeMode === 'light' ? '🌙' : '☀️'}</button>
            <button type="button" onClick={() => setShowSettings((v) => !v)} style={{ padding: '7px 13px', borderRadius: 10, border: `1px solid ${t.border}`, background: t.subBg, color: t.text, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>{showSettings ? '閉じる' : '設定'}</button>
            {session && <button type="button" onClick={handleLogout} style={{ padding: '7px 11px', borderRadius: 10, border: `1px solid ${t.border}`, background: t.subBg, color: t.muted, fontSize: 12, cursor: 'pointer' }}>ログアウト</button>}
          </div>
        </header>

        {showSettings && (
          <section style={{ marginTop: 12, padding: 16, borderRadius: 16, border: `1px solid ${t.border}`, background: t.card, boxShadow: t.shadow }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, color: t.muted }}>設定と会話履歴はアカウントごとに Supabase とブラウザへ保存されます。</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" onClick={clearHistory} style={{ padding: '5px 10px', borderRadius: 8, border: `1px solid ${t.border}`, background: t.subBg, color: t.muted, fontSize: 12, cursor: 'pointer' }}>履歴クリア</button>
                <button type="button" onClick={clearIntervalsSettings} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid rgba(244,63,94,0.35)', background: 'rgba(244,63,94,0.08)', color: '#e11d48', fontSize: 12, cursor: 'pointer' }}>Intervalsクリア</button>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
              <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="Gemini API Key（必須）" style={{ padding: '10px 12px', borderRadius: 10, border: `1px solid ${t.border}`, background: t.inputBg, color: t.text }} />
              <input type="text" value={intervalsAthleteId} onChange={(e) => setIntervalsAthleteId(e.target.value)} placeholder="Intervals Athlete ID（例: i568972）" style={{ padding: '10px 12px', borderRadius: 10, border: `1px solid ${t.border}`, background: t.inputBg, color: t.text }} />
              <input type="password" value={intervalsApiKey} onChange={(e) => setIntervalsApiKey(e.target.value)} placeholder="Intervals API Key（任意）" style={{ padding: '10px 12px', borderRadius: 10, border: `1px solid ${t.border}`, background: t.inputBg, color: t.text }} />
            </div>
            <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" onClick={saveSettings} style={{ padding: '9px 18px', borderRadius: 10, border: 'none', background: t.accent, color: t.accentText, fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>保存</button>
            </div>
          </section>
        )}

        <nav style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, marginTop: 14 }}>
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} style={{ padding: '12px 14px', borderRadius: 14, border: `1px solid ${active ? t.accent : t.border}`, background: active ? t.accent : t.card, color: active ? t.accentText : t.text, textAlign: 'left', cursor: 'pointer', boxShadow: t.shadow }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{tab.label}</div>
                <div style={{ fontSize: 11, opacity: active ? 0.9 : 0.7, marginTop: 2 }}>{tab.desc}</div>
              </button>
            );
          })}
        </nav>

        <main style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.7fr) minmax(290px, 1fr)', gap: 14, marginTop: 14, alignItems: 'start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {activeTab === 'coach' && renderQueryForm('練習メニュー、疲労感、ケアなどを相談...')}

            {activeTab === 'log' && (
              <section style={{ padding: 16, borderRadius: 16, border: `1px solid ${t.border}`, background: t.card, boxShadow: t.shadow, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>TCX / GPX / CSV 全文パース・実地図・比較分析</div>
                    <div style={{ fontSize: 12, color: t.muted }}>カードを選ぶと、そのログの実地図と心拍/ペース/パワー/標高グラフを表示します。</div>
                  </div>
                  <label style={{ padding: '8px 14px', borderRadius: 10, background: t.accent, color: t.accentText, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                    ファイル追加（複数可）
                    <input type="file" accept=".tcx,.gpx,.csv,.txt" multiple onChange={handleFileAttach} style={{ display: 'none' }} />
                  </label>
                </div>

                {attachedLogs.length > 0 && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8 }}>
                    {attachedLogs.map((item) => {
                      const isSel = activeLog?.id === item.id;
                      return (
                        <div
                          key={item.id}
                          onClick={() => setSelectedLogId(item.id)}
                          style={{
                            padding: 10,
                            borderRadius: 12,
                            border: `1.5px solid ${isSel ? t.accent : t.border}`,
                            background: t.subBg,
                            cursor: 'pointer',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'center' }}>
                            <span style={{ fontSize: 12, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.fileName}</span>
                            <button type="button" onClick={(ev) => { ev.stopPropagation(); removeAttachedLog(item.id); }} style={{ border: 'none', background: 'none', color: t.muted, cursor: 'pointer', fontSize: 13 }}>×</button>
                          </div>
                          <div style={{ fontSize: 11, color: t.muted, marginTop: 4 }}>
                            {item.summary.distKm || 0}km {item.summary.durationLabel ? `/ ${item.summary.durationLabel}` : ''} {item.summary.ef ? `/ EF:${item.summary.ef}` : ''}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {activeLog && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <LeafletRouteMap coords={activeLog.coords} theme={t} />
                    <ActivityMetricsChart series={activeLog.chartSeries} theme={t} />
                  </div>
                )}

                <textarea value={noteContext} onChange={(e) => setNoteContext(e.target.value)} placeholder="気温、シューズ、体感、比較したいポイントなどがあればメモ..." rows={2} style={{ width: '100%', padding: 12, borderRadius: 12, border: `1px solid ${t.border}`, background: t.inputBg, color: t.text, fontSize: 13 }} />

                {renderQueryForm(attachedLogs.length >= 2 ? '添付した複数ログの心肺・パワー変化を比較評価して...' : 'ログの振り返りや改善点を質問...')}
              </section>
            )}

            {activeTab === 'condition' && (
              <section style={{ padding: 16, borderRadius: 16, border: `1px solid ${t.border}`, background: t.card, boxShadow: t.shadow, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>コンディション診断</div>
                {renderQueryForm('今日の睡眠・HRV・CTL/ATL/TSB・今週の負荷を踏まえて練習可否を相談...')}
              </section>
            )}

            {activeTab === 'race' && (
              <section style={{ padding: 16, borderRadius: 16, border: `1px solid ${t.border}`, background: t.card, boxShadow: t.shadow, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>レース戦略・通過計画</div>
                <textarea value={raceContext} onChange={(e) => setRaceContext(e.target.value)} placeholder="目標タイム、累積標高、エイド計画、補給方針..." rows={3} style={{ width: '100%', padding: 12, borderRadius: 12, border: `1px solid ${t.border}`, background: t.inputBg, color: t.text, fontSize: 13 }} />
                {renderQueryForm('レースの通過計画や補給戦略を相談...')}
              </section>
            )}

            {visibleReports.map((r) => (
              <article key={r.id} style={{ padding: 18, borderRadius: 16, border: `1px solid ${r.isError ? t.errorBorder : t.border}`, background: r.isError ? t.errorBg : t.card, boxShadow: t.shadow }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontWeight: 700, fontSize: 14, color: r.isError ? t.errorText : t.accent }}>{r.title}</span>
                    {r.meta && <span style={{ fontSize: 11, color: t.muted }}>{r.meta}</span>}
                  </div>
                  <button type="button" onClick={() => handleCopy(r.id, r.text)} style={{ padding: '4px 10px', borderRadius: 8, border: `1px solid ${t.border}`, background: t.subBg, color: t.text, fontSize: 11, cursor: 'pointer' }}>{copiedId === r.id ? 'コピー済' : 'コピー'}</button>
                </div>
                {r.query && <div style={{ fontSize: 12, color: t.muted, marginBottom: 10, paddingBottom: 8, borderBottom: `1px solid ${t.border}` }}>Q: {r.query}</div>}
                <div style={{ fontSize: 14, lineHeight: 1.7, color: r.isError ? t.errorText : t.text }}>{renderFormattedText(r.text, t)}</div>
              </article>
            ))}
          </div>

          <aside style={{ padding: 16, borderRadius: 16, border: `1px solid ${t.border}`, background: t.card, boxShadow: t.shadow }}>
            <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 10 }}>Training Load（直近推移）</div>
            <LoadChart series={activeSeries} theme={t} isSample={loadSeries.length === 0} />
            <PeriodStatsPanel stats={periodStats} theme={t} />
          </aside>
        </main>
      </div>
    </div>
  );
}
