'use client';

import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { createClient } from '@supabase/supabase-js';
import FitParser from 'fit-file-parser';

const GAS_URL = process.env.NEXT_PUBLIC_GAS_URL || '';
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const supabase = SUPABASE_URL && SUPABASE_ANON_KEY ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const STORAGE_KEYS = {
  geminiKey: 'team100mile_gemini_key',
  intervalsAthleteId: 'team100mile_intervals_athlete_id',
  intervalsApiKey: 'team100mile_intervals_api_key',
  theme: 'team100mile_theme',
  mode: 'team100mile_mode',
  history: 'team100mile_chat_history',
  loadSeries: 'team100mile_load_series',
  periodStats: 'team100mile_period_stats',
  recentActivities: 'team100mile_recent_activities',
  levelProfile: 'team100mile_level_profile',
};

const TABS = [
  { id: 'coach', label: 'コーチ', desc: '相談・ブリーフィング' },
  { id: 'log', label: 'ログ解析', desc: 'FIT/TCX/GPX・地図・比較' },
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
  text: 'T100M へようこそ。右上の「設定」から Gemini API キーを登録してください。Intervals.icu の Athlete ID と API キーを入れると、履歴からレベル・負荷基準を推定し、練習の狙いと身体感覚フィードバックを踏まえたブリーフィングを作成します。',
  isError: false,
};

const OVERLAY_COLORS = ['#e11d48', '#2563eb', '#0d9488', '#d97706', '#7c3aed', '#059669'];

const THEMES = {
  light: {
    bg: '#f4f7f9', card: '#ffffff', subBg: '#f8fafc', border: '#e2e8f0', text: '#0f172a', muted: '#64748b',
    accent: '#0d9488', accentText: '#ffffff', inputBg: '#ffffff', shadow: '0 2px 10px rgba(15,23,42,0.05)',
    badgeOkBg: 'rgba(13,148,136,0.1)', badgeOkText: '#0f766e', badgeOkBorder: 'rgba(13,148,136,0.3)',
    badgeOffBg: '#f1f5f9', badgeOffText: '#64748b', badgeOffBorder: '#cbd5e1',
    errorBg: '#fef2f2', errorBorder: '#fecaca', errorText: '#991b1b',
    ctl: '#0d9488', atl: '#f59e0b', tsb: '#2563eb', hr: '#e11d48',
  },
  dark: {
    bg: '#070b14', card: '#0f172a', subBg: '#020617', border: '#1e293b', text: '#e2e8f0', muted: '#94a3b8',
    accent: '#22d3ee', accentText: '#020617', inputBg: '#020617', shadow: 'none',
    badgeOkBg: 'rgba(16,185,129,0.15)', badgeOkText: '#6ee7b7', badgeOkBorder: 'rgba(16,185,129,0.4)',
    badgeOffBg: '#1e293b', badgeOffText: '#94a3b8', badgeOffBorder: '#334155',
    errorBg: 'rgba(69,10,10,0.35)', errorBorder: 'rgba(244,63,94,0.45)', errorText: '#fecdd3',
    ctl: '#2dd4bf', atl: '#fbbf24', tsb: '#60a5fa', hr: '#fb7185',
  },
};

const formatDuration = (sec) => (!sec || sec <= 0 ? '-' : `${Math.floor(sec / 3600)}h${String(Math.floor((sec % 3600) / 60)).padStart(2, '0')}m`);
const formatPaceSec = (s) => (!s || !Number.isFinite(s) || s <= 0 ? '-' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}/km`);
const downsample = (arr, max = 220) => (!Array.isArray(arr) || arr.length <= max ? arr || [] : arr.filter((_, i) => i % Math.ceil(arr.length / max) === 0 || i === arr.length - 1));

function getTagText(parent, localName) {
  const direct = parent?.getElementsByTagName(localName);
  if (direct?.length) return direct[0].textContent || '';
  const all = parent?.getElementsByTagName('*') || [];
  for (let i = 0; i < all.length; i++) if (all[i].localName === localName) return all[i].textContent || '';
  return '';
}

function haversineM(lat1, lon1, lat2, lon2) {
  const R = 6371000, r = (d) => (d * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function isValidLatLng(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return false;
  if (lat === 0 && lon === 0) return false;
  return true;
}

function computeRawElevGain(altitudes, maxJumpM = 120) {
  const clean = (altitudes || []).filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (clean.length < 2) return { gainM: 0, minAlt: null, maxAlt: null };

  let gainM = 0;
  let prev = clean[0];
  let minAlt = clean[0];
  let maxAlt = clean[0];

  for (let i = 1; i < clean.length; i++) {
    const cur = clean[i];
    if (cur < minAlt) minAlt = cur;
    if (cur > maxAlt) maxAlt = cur;
    const diff = cur - prev;
    if (diff > 0 && diff < maxJumpM) {
      gainM += diff;
    }
    prev = cur;
  }

  return {
    gainM: Math.round(gainM),
    minAlt: Math.round(minAlt),
    maxAlt: Math.round(maxAlt),
  };
}

function buildSummaryAndLines({ fileName, sport, totalDistM, totalTimeSec, altitudes, points, lapMeta }) {
  const elevStats = computeRawElevGain(altitudes, 120);
  const totalElevGainM = elevStats.gainM;

  const wVals = lapMeta.map((l) => l.lapAvgW).filter((v) => v != null).sort((a, b) => a - b);
  const pVals = lapMeta.map((l) => l.paceSecKm).filter((v) => v != null && Number.isFinite(v)).sort((a, b) => a - b);
  const midW = wVals.length ? wVals[Math.floor(wVals.length / 2)] : null;
  const midPace = pVals.length ? pVals[Math.floor(pVals.length / 2)] : null;

  const workLaps = [];
  const restLaps = [];
  lapMeta.forEach((l) => {
    let isWork = false;
    if (midW != null && l.lapAvgW != null) {
      isWork = l.lapAvgW >= midW;
    } else if (midPace != null && l.paceSecKm != null) {
      isWork = l.paceSecKm <= midPace;
    } else {
      isWork = l.idx % 2 === 0;
    }
    (isWork ? workLaps : restLaps).push(l);
  });

  const avgOf = (arr, getter) => {
    const vals = arr.map(getter).filter((v) => typeof v === 'number' && Number.isFinite(v));
    if (!vals.length) return null;
    return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  };

  const workAvgW = avgOf(workLaps, (l) => l.lapAvgW);
  const restAvgW = avgOf(restLaps, (l) => l.lapAvgW);
  const maxHrFromLaps = lapMeta.reduce((m, l) => (l.lapMaxHr != null && (m == null || l.lapMaxHr > m) ? l.lapMaxHr : m), null);
  const hrs = points.map((p) => p.hr).filter(Boolean);
  const maxHrFromPts = hrs.length ? Math.max(...hrs) : null;
  const maxHrAll = maxHrFromLaps != null && maxHrFromPts != null
    ? Math.max(maxHrFromLaps, maxHrFromPts)
    : (maxHrFromLaps ?? maxHrFromPts);

  const workMaxHr = workLaps.length
    ? workLaps.reduce((m, l) => (l.lapMaxHr != null && (m == null || l.lapMaxHr > m) ? l.lapMaxHr : m), null)
    : null;

  const sampleLaps = (arr, maxCount = 24) => {
    if (arr.length <= maxCount) return arr;
    const picked = [];
    for (let i = 0; i < maxCount; i++) {
      const idx = Math.round((i * (arr.length - 1)) / (maxCount - 1));
      if (!picked.some((x) => x.idx === arr[idx].idx)) picked.push(arr[idx]);
    }
    return picked;
  };

  const sampled = sampleLaps(lapMeta, 24);
  const isSampled = lapMeta.length > 24;

  const half = Math.max(1, Math.floor(lapMeta.length / 2));
  const firstHalfW = avgOf(lapMeta.slice(0, half), (l) => l.lapAvgW);
  const secondHalfW = avgOf(lapMeta.slice(half), (l) => l.lapAvgW);
  const halfNote = lapMeta.length >= 4 && (firstHalfW != null || secondHalfW != null)
    ? ` / 前後半W:${firstHalfW ?? '-'}→${secondHalfW ?? '-'}`
    : '';

  const ws = points.map((p) => p.watts).filter(Boolean);
  const avgHr = hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : null;
  const avgW = ws.length ? Math.round(ws.reduce((a, b) => a + b, 0) / ws.length) : null;
  const distKm = Number((totalDistM / 1000).toFixed(2));
  const summary = {
    fileName,
    sport,
    distKm,
    durationSec: Math.round(totalTimeSec),
    durationLabel: formatDuration(totalTimeSec),
    elevGainM: totalElevGainM,
    elevMinM: elevStats.minAlt,
    elevMaxM: elevStats.maxAlt,
    avgPace: formatPaceSec(totalDistM > 0 ? totalTimeSec / (totalDistM / 1000) : 0),
    avgHr,
    maxHr: maxHrAll,
    avgW,
    workAvgW,
    restAvgW,
    lapCount: lapMeta.length,
    ef: avgW && avgHr ? Number((avgW / avgHr).toFixed(2)) : null,
  };

  const statsLine = lapMeta.length
    ? `Stats: ラップ${lapMeta.length}本 / 最大HR:${maxHrAll ?? '-'} / 疾走平均W:${workAvgW ?? '-'} / リカバリー平均W:${restAvgW ?? '-'}${workMaxHr != null ? ` / 疾走最大HR:${workMaxHr}` : ''}${halfNote}`
    : '';

  const lapsLine = lapMeta.length
    ? `${isSampled ? `Laps(抜粋${sampled.length}/${lapMeta.length}): ` : 'Laps: '}${sampled.map((l) => l.label).join(' | ')}`
    : '';

  const compactText = [
    `[${sport}:${fileName}] ${distKm}km / ${summary.durationLabel} / D+${summary.elevGainM}m / HR:${avgHr || '-'} (max ${maxHrAll || '-'}) / W:${avgW || '-'}`,
    statsLine,
    lapsLine,
  ].filter(Boolean).join('\n');

  return {
    summary,
    compactText,
    coords: downsample(points.filter((p) => isValidLatLng(p.lat, p.lon)).map((p) => [p.lat, p.lon]), 350),
    chartSeries: downsample(points, 220),
  };
}

function parseTcxFull(rawText, fileName) {
  const doc = new DOMParser().parseFromString(rawText, 'application/xml');
  const lapEls = Array.from(doc.getElementsByTagName('Lap'));
  const points = [];
  const altitudes = [];
  let totalTimeSec = 0, totalDistM = 0;

  const lapMeta = lapEls.map((lapEl, idx) => {
    const lapSec = Number(getTagText(lapEl, 'TotalTimeSeconds')) || 0;
    const lapDistM = Number(getTagText(lapEl, 'DistanceMeters')) || 0;
    totalTimeSec += lapSec;
    totalDistM += lapDistM;

    const tps = Array.from(lapEl.getElementsByTagName('Trackpoint'));
    const lapHrs = [];
    const lapWs = [];

    tps.forEach((tp) => {
      const latRaw = getTagText(tp, 'LatitudeDegrees').trim();
      const lonRaw = getTagText(tp, 'LongitudeDegrees').trim();
      const lat = latRaw === '' ? null : Number(latRaw);
      const lon = lonRaw === '' ? null : Number(lonRaw);
      const hr = Number(getTagText(tp, 'HeartRateBpm')) || null;
      const watts = Number(getTagText(tp, 'Watts')) || null;
      const spd = Number(getTagText(tp, 'Speed')) || null;
      const alt = Number(getTagText(tp, 'AltitudeMeters'));
      const distM = Number(getTagText(tp, 'DistanceMeters'));
      if (Number.isFinite(alt)) altitudes.push(alt);
      if (hr && hr > 30) lapHrs.push(hr);
      if (watts && watts > 0) lapWs.push(watts);
      points.push({
        lat: isValidLatLng(lat, lon) ? lat : null,
        lon: isValidLatLng(lat, lon) ? lon : null,
        distKm: Number.isFinite(distM) ? Number((distM / 1000).toFixed(3)) : null,
        hr: hr && hr > 30 ? hr : null,
        watts: watts && watts > 0 ? watts : null,
        paceSecKm: spd && spd > 0.4 ? Math.min(1800, Math.round(1000 / spd)) : null,
        alt: Number.isFinite(alt) ? Number(alt.toFixed(1)) : null,
      });
    });

    const lapAvgHr = lapHrs.length ? Math.round(lapHrs.reduce((a, b) => a + b, 0) / lapHrs.length) : null;
    const lapMaxHr = lapHrs.length ? Math.max(...lapHrs) : null;
    const lapAvgW = lapWs.length ? Math.round(lapWs.reduce((a, b) => a + b, 0) / lapWs.length) : null;
    const paceSecKm = lapDistM > 0 && lapSec > 0 ? lapSec / (lapDistM / 1000) : null;
    const paceLabel = paceSecKm ? formatPaceSec(paceSecKm) : '-';
    const label = `L${idx + 1}:${(lapDistM / 1000).toFixed(2)}km/${formatDuration(lapSec)}(${paceLabel}${lapAvgHr ? `,HR${lapAvgHr}` : ''}${lapMaxHr ? `/max${lapMaxHr}` : ''}${lapAvgW ? `,${lapAvgW}W` : ''})`;
    return { idx, lapSec, lapDistM, lapAvgHr, lapMaxHr, lapAvgW, paceSecKm, label };
  });

  return buildSummaryAndLines({
    fileName,
    sport: 'TCX',
    totalDistM,
    totalTimeSec,
    altitudes,
    points,
    lapMeta,
  });
}

function parseGpxFull(rawText, fileName) {
  const trkpts = Array.from(new DOMParser().parseFromString(rawText, 'application/xml').getElementsByTagName('trkpt'));
  const points = [];
  const altitudes = [];
  let totalDistM = 0, prevLat = null, prevLon = null, prevMs = null, t0 = null, t1 = null;
  trkpts.forEach((pt) => {
    const latAttr = pt.getAttribute('lat');
    const lonAttr = pt.getAttribute('lon');
    const lat = latAttr == null || latAttr.trim() === '' ? NaN : Number(latAttr);
    const lon = lonAttr == null || lonAttr.trim() === '' ? NaN : Number(lonAttr);
    const alt = Number(getTagText(pt, 'ele')), ms = Date.parse(getTagText(pt, 'time')) || null;
    const hr = Number(getTagText(pt, 'hr')) || null;
    if (Number.isFinite(alt)) altitudes.push(alt);
    if (prevLat != null && prevLon != null && isValidLatLng(lat, lon)) {
      const seg = haversineM(prevLat, prevLon, lat, lon);
      totalDistM += seg;
      points.push({
        lat,
        lon,
        distKm: Number((totalDistM / 1000).toFixed(3)),
        hr: hr && hr > 30 ? hr : null,
        watts: null,
        paceSecKm: prevMs && ms && ms > prevMs ? Math.min(1800, Math.round(1000 / (seg / ((ms - prevMs) / 1000)))) : null,
        alt: Number.isFinite(alt) ? Number(alt.toFixed(1)) : null,
      });
    }
    if (ms && !t0) t0 = ms;
    if (ms) t1 = ms;
    if (isValidLatLng(lat, lon)) { prevLat = lat; prevLon = lon; }
    if (ms) prevMs = ms;
  });
  const dur = t0 && t1 ? Math.max(0, (t1 - t0) / 1000) : 0;
  return buildSummaryAndLines({
    fileName,
    sport: 'GPX',
    totalDistM,
    totalTimeSec: dur,
    altitudes,
    points,
    lapMeta: [],
  });
}

function parseFitFull(arrayBuffer, fileName) {
  return new Promise((resolve, reject) => {
    const parser = new FitParser({
      force: true,
      speedUnit: 'm/s',
      lengthUnit: 'm',
      elapsedRecordField: true,
      mode: 'both',
    });

    parser.parse(arrayBuffer, (error, data) => {
      if (error || !data) {
        reject(new Error(error?.message || 'FITファイルの解析に失敗しました。'));
        return;
      }

      const records = Array.isArray(data.records) ? data.records : [];
      const sessions = Array.isArray(data.sessions) ? data.sessions : [];
      const laps = Array.isArray(data.laps) ? data.laps : [];
      const session = sessions[0] || {};

      const points = [];
      const altitudes = [];
      let fallbackDistM = 0;
      let prevLat = null, prevLon = null;

      records.forEach((rec) => {
        const lat = typeof rec.position_lat === 'number' ? rec.position_lat : null;
        const lon = typeof rec.position_long === 'number' ? rec.position_long : null;
        const valid = isValidLatLng(lat, lon);
        if (valid && prevLat != null && prevLon != null) {
          fallbackDistM += haversineM(prevLat, prevLon, lat, lon);
        }
        if (valid) { prevLat = lat; prevLon = lon; }

        const alt = typeof rec.enhanced_altitude === 'number'
          ? rec.enhanced_altitude
          : (typeof rec.altitude === 'number' ? rec.altitude : null);
        if (alt != null && Number.isFinite(alt)) altitudes.push(alt);

        const distM = typeof rec.distance === 'number' && Number.isFinite(rec.distance) ? rec.distance : fallbackDistM;
        const spd = typeof rec.enhanced_speed === 'number' ? rec.enhanced_speed : (typeof rec.speed === 'number' ? rec.speed : null);
        const hr = typeof rec.heart_rate === 'number' && rec.heart_rate > 30 ? rec.heart_rate : null;
        const watts = typeof rec.power === 'number' && rec.power > 0 ? rec.power : null;

        points.push({
          lat: valid ? lat : null,
          lon: valid ? lon : null,
          distKm: Number((distM / 1000).toFixed(3)),
          hr,
          watts,
          paceSecKm: spd && spd > 0.4 ? Math.min(1800, Math.round(1000 / spd)) : null,
          alt: alt != null && Number.isFinite(alt) ? Number(alt.toFixed(1)) : null,
        });
      });

      const lapMeta = laps.map((lap, idx) => {
        const lapSec = Number(lap.total_timer_time || lap.total_elapsed_time || 0);
        const lapDistM = Number(lap.total_distance || 0);
        const lapAvgHr = typeof lap.avg_heart_rate === 'number' && lap.avg_heart_rate > 30 ? Math.round(lap.avg_heart_rate) : null;
        const lapMaxHr = typeof lap.max_heart_rate === 'number' && lap.max_heart_rate > 30 ? Math.round(lap.max_heart_rate) : null;
        const lapAvgW = typeof lap.avg_power === 'number' && lap.avg_power > 0 ? Math.round(lap.avg_power) : null;
        const paceSecKm = lapDistM > 0 && lapSec > 0 ? lapSec / (lapDistM / 1000) : null;
        const paceLabel = paceSecKm ? formatPaceSec(paceSecKm) : '-';
        const label = `L${idx + 1}:${(lapDistM / 1000).toFixed(2)}km/${formatDuration(lapSec)}(${paceLabel}${lapAvgHr ? `,HR${lapAvgHr}` : ''}${lapMaxHr ? `/max${lapMaxHr}` : ''}${lapAvgW ? `,${lapAvgW}W` : ''})`;
        return { idx, lapSec, lapDistM, lapAvgHr, lapMaxHr, lapAvgW, paceSecKm, label };
      });

      const totalDistM = typeof session.total_distance === 'number' && session.total_distance > 0
        ? session.total_distance
        : fallbackDistM;
      const totalTimeSec = typeof session.total_timer_time === 'number' && session.total_timer_time > 0
        ? session.total_timer_time
        : (typeof session.total_elapsed_time === 'number' ? session.total_elapsed_time : 0);

      resolve(buildSummaryAndLines({
        fileName,
        sport: 'FIT',
        totalDistM,
        totalTimeSec,
        altitudes,
        points,
        lapMeta,
      }));
    });
  });
}

class MapErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || '地図の描画に失敗しました。' };
  }
  componentDidCatch() {}
  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 14, borderRadius: 12, border: `1px solid ${this.props.theme.errorBorder}`, background: this.props.theme.errorBg, color: this.props.theme.errorText, fontSize: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span>地図の読み込みエラー: {this.state.message}</span>
          <button type="button" onClick={() => this.setState({ hasError: false, message: '' })} style={{ padding: '4px 10px', borderRadius: 8, border: `1px solid ${this.props.theme.border}`, background: this.props.theme.card, color: this.props.theme.text, cursor: 'pointer', fontSize: 12 }}>再試行</button>
        </div>
      );
    }
    return this.props.children;
  }
}

function LeafletRouteMap({ coords, theme }) {
  const elRef = useRef(null);
  const mapRef = useRef(null);

  const safeCoords = useMemo(() => {
    if (!Array.isArray(coords)) return [];
    const cleaned = [];
    for (const pt of coords) {
      if (!Array.isArray(pt) || pt.length < 2) continue;
      const lat = Number(pt[0]);
      const lon = Number(pt[1]);
      if (!isValidLatLng(lat, lon)) continue;
      const prev = cleaned[cleaned.length - 1];
      if (prev && haversineM(prev[0], prev[1], lat, lon) > 50000) continue;
      cleaned.push([lat, lon]);
    }
    return cleaned;
  }, [coords]);

  useEffect(() => {
    const container = elRef.current;
    if (!container || safeCoords.length < 2) return;

    if (!document.getElementById('leaflet-css-cdn')) {
      const link = document.createElement('link');
      link.id = 'leaflet-css-cdn';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    let cancelled = false;
    import('leaflet')
      .then((mod) => {
        if (cancelled || !elRef.current) return;
        const L = mod.default || mod;

        if (mapRef.current) {
          try {
            mapRef.current.off();
            mapRef.current.remove();
          } catch {}
          mapRef.current = null;
        }

        const map = L.map(elRef.current, { scrollWheelZoom: false });
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap',
          maxZoom: 18,
        }).addTo(map);

        const poly = L.polyline(safeCoords, { color: theme.accent, weight: 4 }).addTo(map);
        try {
          const bounds = poly.getBounds();
          if (bounds && bounds.isValid()) {
            map.fitBounds(bounds, { padding: [18, 18] });
          } else {
            map.setView(safeCoords[0], 12);
          }
        } catch {
          map.setView(safeCoords[0], 12);
        }
        mapRef.current = map;
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (mapRef.current) {
        try {
          mapRef.current.off();
          mapRef.current.remove();
        } catch {}
        mapRef.current = null;
      }
    };
  }, [safeCoords, theme.accent]);

  if (safeCoords.length < 2) {
    return <div style={{ padding: 14, fontSize: 12, color: theme.muted }}>GPS座標なし</div>;
  }

  return (
    <div
      ref={elRef}
      style={{
        width: '100%',
        height: 260,
        borderRadius: 12,
        overflow: 'hidden',
        border: `1px solid ${theme.border}`,
      }}
    />
  );
}

function ActivityMetricsChart({ logs, activeLogId, onSelectLog, onRemoveLog, theme }) {
  const [metric, setMetric] = useState('alt');
  const [overlayAll, setOverlayAll] = useState(true);
  const [, setHoverIdx] = useState(null);

  const meta = {
    hr: { label: '心拍', unit: 'bpm', fmt: (v) => `${Math.round(v)}` },
    pace: { label: 'ペース', unit: '/km', fmt: (v) => formatPaceSec(v).replace('/km', '') },
    power: { label: 'パワー', unit: 'W', fmt: (v) => `${Math.round(v)}` },
    alt: { label: '標高', unit: 'm', fmt: (v) => `${Math.round(v)}` },
  }[metric];

  const targetLogs = overlayAll ? logs : logs.filter((l) => l.id === activeLogId);
  const series = targetLogs.map((log) => {
    const colorIdx = logs.findIndex((x) => x.id === log.id);
    const color = OVERLAY_COLORS[(colorIdx >= 0 ? colorIdx : 0) % OVERLAY_COLORS.length];
    const pts = (log.chartSeries || [])
      .map((p, idx) => ({
        x: typeof p.distKm === 'number' && p.distKm > 0 ? p.distKm : idx,
        distKm: typeof p.distKm === 'number' ? p.distKm : null,
        y: p[metric === 'pace' ? 'paceSecKm' : metric === 'power' ? 'watts' : metric],
      }))
      .filter((d) => typeof d.y === 'number' && Number.isFinite(d.y));
    return { id: log.id, name: log.fileName, color, pts };
  }).filter((s) => s.pts.length >= 2);

  const activeLog = logs.find((x) => x.id === activeLogId) || logs[0] || null;
  const maxDist = Math.max(1, ...targetLogs.map((l) => Number(l.summary?.distKm) || 0));

  return (
    <div style={{ padding: 12, borderRadius: 12, border: `1px solid ${theme.border}`, background: theme.subBg, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        {logs.map((log, idx) => {
          const isAct = log.id === activeLogId;
          const color = OVERLAY_COLORS[idx % OVERLAY_COLORS.length];
          return (
            <div key={log.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 8px', borderRadius: 999, border: `1px solid ${isAct ? color : theme.border}`, background: isAct ? theme.card : 'transparent', fontSize: 12 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: color }} />
              <button type="button" onClick={() => onSelectLog?.(log.id)} style={{ border: 'none', background: 'none', color: theme.text, fontWeight: isAct ? 700 : 500, cursor: 'pointer', padding: 0, fontSize: 12 }}>
                {log.fileName} ({log.summary?.distKm ?? '-'}km)
              </button>
              {onRemoveLog && (
                <button type="button" onClick={() => onRemoveLog(log.id)} title="削除" style={{ border: 'none', background: 'none', color: theme.muted, cursor: 'pointer', padding: 0, fontSize: 12 }}>×</button>
              )}
            </div>
          );
        })}
      </div>

      {activeLog?.summary && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 12, color: theme.muted }}>
          <span>選択中: <strong style={{ color: theme.text }}>{activeLog.fileName}</strong></span>
          <span>距離: <strong style={{ color: theme.text }}>{activeLog.summary.distKm ?? '-'} km</strong></span>
          <span>時間: <strong style={{ color: theme.text }}>{activeLog.summary.durationLabel ?? '-'}</strong></span>
          <span>獲得標高: <strong style={{ color: theme.text }}>D+{activeLog.summary.elevGainM ?? '-'} m</strong></span>
          {activeLog.summary.avgHr && <span>平均HR: <strong style={{ color: theme.text }}>{activeLog.summary.avgHr} bpm</strong></span>}
          {activeLog.summary.avgW && <span>平均W: <strong style={{ color: theme.text }}>{activeLog.summary.avgW} W</strong></span>}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <button type="button" onClick={() => setOverlayAll((v) => !v)} style={{ padding: '4px 10px', borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.card, color: theme.text, fontSize: 12, cursor: 'pointer' }}>
            {overlayAll ? '重ね表示中' : '単体表示中'}
          </button>
          <span style={{ fontSize: 12, color: theme.muted }}>縦軸: {meta.label} ({meta.unit})</span>
        </div>
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {[['hr', '心拍'], ['pace', 'ペース'], ['power', 'パワー'], ['alt', '標高']].map(([k, l]) => (
            <button key={k} type="button" onClick={() => setMetric(k)} style={{ padding: '4px 9px', borderRadius: 8, border: `1px solid ${metric === k ? theme.accent : theme.border}`, background: metric === k ? theme.accent : theme.card, color: metric === k ? theme.accentText : theme.text, fontSize: 12, cursor: 'pointer' }}>{l}</button>
          ))}
        </div>
      </div>

      {!series.length ? (
        <div style={{ padding: 14, fontSize: 12, color: theme.muted }}>このログには「{meta.label}」データがありません。</div>
      ) : (() => {
        const ys = series.flatMap((s) => s.pts.map((d) => d.y));
        const minY = Math.min(...ys), maxY = Math.max(...ys), spanY = Math.max(1, maxY - minY);
        const midY = minY + spanY / 2;
        const left = 56, right = 620, top = 16, bottom = 148, w = right - left, h = bottom - top;
        const yTicks = [maxY, midY, minY];
        const xTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => ({ r, km: (maxDist * r).toFixed(1) }));
        return (
          <svg viewBox="0 0 640 182" style={{ width: '100%', height: 'auto', display: 'block' }} onMouseLeave={() => setHoverIdx(null)}>
            {yTicks.map((yv, i) => {
              const py = top + (i / 2) * h;
              return (
                <g key={i}>
                  <line x1={left} y1={py} x2={right} y2={py} stroke={theme.border} strokeDasharray="3 3" />
                  <text x={left - 6} y={py + 3} textAnchor="end" fontSize="10" fill={theme.muted}>{meta.fmt(yv)}</text>
                </g>
              );
            })}
            <line x1={left} y1={top} x2={left} y2={bottom} stroke={theme.border} />
            <line x1={left} y1={bottom} x2={right} y2={bottom} stroke={theme.border} />
            {xTicks.map((xt, i) => {
              const px = left + xt.r * w;
              return (
                <g key={i}>
                  <line x1={px} y1={bottom} x2={px} y2={bottom + 4} stroke={theme.border} />
                  <text x={px} y={bottom + 16} textAnchor="middle" fontSize="10" fill={theme.muted}>{xt.km}km</text>
                </g>
              );
            })}
            <text x={left + w / 2} y={179} textAnchor="middle" fontSize="10" fill={theme.muted}>横軸: 距離 (km)</text>
            {series.map((s) => {
              const ptsStr = s.pts.map((d, i) => {
                const xRatio = d.distKm != null && maxDist > 0 ? Math.min(1, d.distKm / maxDist) : i / Math.max(1, s.pts.length - 1);
                const yRatio = (d.y - minY) / spanY;
                return `${left + xRatio * w},${bottom - yRatio * h}`;
              }).join(' ');
              return <polyline key={s.id} fill="none" stroke={s.color} strokeWidth="2.2" points={ptsStr} />;
            })}
          </svg>
        );
      })()}
    </div>
  );
}

function renderFormattedText(text, theme) {
  const lines = String(text || '').split('\n');
  const formatInline = (line) =>
    line.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith('**') && part.endsWith('**')
        ? <strong key={i} style={{ color: theme.text, fontWeight: 700 }}>{part.slice(2, -2)}</strong>
        : part
    );
  return lines.map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={idx} style={{ height: 8 }} />;
    if (trimmed === '---') return <hr key={idx} style={{ border: 'none', borderTop: `1px solid ${theme.border}`, margin: '12px 0' }} />;
    if (trimmed.startsWith('### ')) return <h3 key={idx} style={{ fontSize: 16, fontWeight: 700, color: theme.accent, margin: '12px 0 6px' }}>{formatInline(trimmed.slice(4))}</h3>;
    if (trimmed.startsWith('## ')) return <h2 key={idx} style={{ fontSize: 17, fontWeight: 700, color: theme.text, margin: '14px 0 6px' }}>{formatInline(trimmed.slice(3))}</h2>;
    if (trimmed.startsWith('* ') || trimmed.startsWith('- ')) {
      return <div key={idx} style={{ display: 'flex', gap: 8, marginLeft: 4, marginBottom: 4 }}><span style={{ color: theme.accent }}>•</span><span>{formatInline(trimmed.slice(2))}</span></div>;
    }
    return <div key={idx} style={{ marginBottom: 4 }}>{formatInline(line)}</div>;
  });
}

function PeriodStatsPanel({ stats, levelProfile, theme }) {
  const [granularity, setGranularity] = useState('weekly');
  const [barKey, setBarKey] = useState('distKm');
  const [hoveredKey, setHoveredKey] = useState('');

  if (!stats) {
    return (
      <div style={{ fontSize: 12, color: theme.muted, marginTop: 14, paddingTop: 14, borderTop: `1px solid ${theme.border}` }}>
        ※「相談する」実行で週別・月別データと推定レベルを取得します。
      </div>
    );
  }

  const series = granularity === 'monthly' ? (stats.monthlySeries || []) : (stats.weeklySeries || []);
  const maxVal = Math.max(1, ...series.map((w) => Number(w[barKey]) || 0));
  const unitLabel = barKey === 'distKm' ? 'km' : barKey === 'elevM' ? 'm' : '';
  const formatBarValue = (v) => (barKey === 'distKm' ? Number(v).toFixed(1) : String(Math.round(v)));
  const activeItem = series.find((w) => (w.month || w.week) === hoveredKey) || series[series.length - 1] || null;

  return (
    <div style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${theme.border}` }}>
      {levelProfile?.label && (
        <div style={{ marginBottom: 10, padding: '8px 10px', borderRadius: 10, border: `1px solid ${theme.border}`, background: theme.subBg, fontSize: 12 }}>
          <div style={{ color: theme.muted, fontSize: 11 }}>推定レベル基準（Intervals履歴）</div>
          <div style={{ fontWeight: 700, color: theme.text }}>{levelProfile.label}</div>
          {levelProfile.avgWeeklyKm != null && (
            <div style={{ color: theme.muted, fontSize: 11, marginTop: 2 }}>
              週平均 {levelProfile.avgWeeklyKm}km / D+{levelProfile.avgWeeklyElevM ?? 0}m / 最長 {levelProfile.maxDistKm ?? 0}km
            </div>
          )}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginBottom: 10 }}>
        {[['今週', stats.thisWeek], ['今月', stats.thisMonth]].map(([label, s]) => (
          <div key={label} style={{ padding: 10, borderRadius: 12, border: `1px solid ${theme.border}`, background: theme.subBg, minWidth: 0 }}>
            <div style={{ fontSize: 11, color: theme.muted }}>{label}</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: theme.accent }}>{s?.distKm ?? 0} km</div>
            <div style={{ fontSize: 12, color: theme.text }}>D+{s?.elevM ?? 0}m / Load {s?.load ?? 0}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 6, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 4 }}>
          {[['weekly', '週別'], ['monthly', '月別']].map(([id, l]) => (
            <button key={id} type="button" onClick={() => { setGranularity(id); setHoveredKey(''); }} style={{ padding: '4px 9px', borderRadius: 6, border: `1px solid ${granularity === id ? theme.accent : theme.border}`, background: granularity === id ? theme.accent : theme.subBg, color: granularity === id ? theme.accentText : theme.text, fontSize: 12, cursor: 'pointer' }}>{l}</button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          {[['distKm', '距離'], ['elevM', '標高'], ['load', 'Load']].map(([k, l]) => (
            <button key={k} type="button" onClick={() => setBarKey(k)} style={{ padding: '3px 8px', borderRadius: 6, border: `1px solid ${barKey === k ? theme.accent : theme.border}`, background: barKey === k ? theme.accent : theme.subBg, color: barKey === k ? theme.accentText : theme.muted, fontSize: 12, cursor: 'pointer' }}>{l}</button>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: theme.muted, marginBottom: 4 }}>
        <span>縦軸: {barKey === 'distKm' ? '距離(km)' : barKey === 'elevM' ? '標高(m)' : 'Load'}</span>
        <span>Max: {formatBarValue(maxVal)}{unitLabel}</span>
      </div>

      <div style={{ overflowX: 'auto', paddingBottom: 4 }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 5, height: 108, paddingTop: 14, minWidth: series.length > 6 ? series.length * 48 : 'auto' }}>
          {series.map((w) => {
            const key = w.month || w.week;
            const v = Number(w[barKey]) || 0;
            const pct = Math.max(6, Math.round((v / maxVal) * 100));
            const isSelected = activeItem && (activeItem.month || activeItem.week) === key;
            return (
              <div key={key} onMouseEnter={() => setHoveredKey(key)} onClick={() => setHoveredKey(key)} style={{ flex: 1, minWidth: 40, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, cursor: 'pointer' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: isSelected ? theme.accent : theme.text, whiteSpace: 'nowrap' }}>{formatBarValue(v)}{unitLabel}</div>
                <div style={{ width: '100%', height: 64, display: 'flex', alignItems: 'flex-end' }}>
                  <div style={{ width: '100%', height: `${pct}%`, background: isSelected ? theme.accent : theme.ctl, opacity: isSelected ? 1 : 0.82, borderRadius: '4px 4px 0 0' }} />
                </div>
                <div style={{ fontSize: 10, color: isSelected ? theme.text : theme.muted, whiteSpace: 'nowrap' }}>{key}</div>
              </div>
            );
          })}
        </div>
      </div>

      {activeItem && (
        <div style={{ marginTop: 8, padding: '7px 10px', borderRadius: 10, border: `1px solid ${theme.border}`, background: theme.subBg, fontSize: 12, color: theme.text, display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <strong>{activeItem.month || activeItem.week}</strong>
          <span>{activeItem.distKm} km / D+{activeItem.elevM}m / Load {activeItem.load}{typeof activeItem.count === 'number' ? ` (${activeItem.count}本)` : ''}</span>
        </div>
      )}
    </div>
  );
}

function LoadChart({ series, theme, isSample }) {
  const safe = Array.isArray(series) && series.length > 0 ? series : SAMPLE_LOAD_SERIES;
  const vals = safe.flatMap((d) => [d.ctl, d.atl, d.tsb].filter((v) => typeof v === 'number'));
  const minV = Math.min(-20, ...vals), maxV = Math.max(90, ...vals), span = Math.max(1, maxV - minV);
  const left = 36, right = 348, top = 16, bottom = 126, w = right - left, h = bottom - top;
  const pts = (k) => safe.map((d, i) => `${left + (i / Math.max(1, safe.length - 1)) * w},${top + (1 - (d[k] - minV) / span) * h}`).join(' ');
  const latest = safe[safe.length - 1];
  const ticks = [maxV, Math.round((maxV + minV) / 2), minV];
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginBottom: 10 }}>
        {[['CTL', latest.ctl, theme.ctl], ['ATL', latest.atl, theme.atl], ['TSB', latest.tsb, theme.tsb]].map(([l, v, c]) => (
          <div key={l} style={{ padding: 10, borderRadius: 12, border: `1px solid ${theme.border}`, background: theme.subBg, minWidth: 0 }}>
            <div style={{ fontSize: 11, color: theme.muted }}>{l}</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: c }}>{v}</div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 12, fontSize: 11, color: theme.muted, marginBottom: 4, flexWrap: 'wrap' }}>
        <span style={{ color: theme.ctl }}>● CTL(フィットネス)</span>
        <span style={{ color: theme.atl }}>● ATL(疲労)</span>
        <span style={{ color: theme.tsb }}>● TSB(フォーム)</span>
      </div>
      <svg viewBox="0 0 360 152" style={{ width: '100%', height: 'auto', display: 'block' }}>
        {ticks.map((tv, i) => {
          const py = top + (i / 2) * h;
          return (
            <g key={i}>
              <line x1={left} y1={py} x2={right} y2={py} stroke={theme.border} strokeDasharray="3 3" />
              <text x={left - 5} y={py + 3} textAnchor="end" fontSize="9" fill={theme.muted}>{tv}</text>
            </g>
          );
        })}
        <polyline fill="none" stroke={theme.ctl} strokeWidth="2.4" points={pts('ctl')} />
        <polyline fill="none" stroke={theme.atl} strokeWidth="2.2" points={pts('atl')} />
        <polyline fill="none" stroke={theme.tsb} strokeWidth="2" points={pts('tsb')} />
        {safe.map((d, i) => {
          if (i !== 0 && i !== Math.floor(safe.length / 2) && i !== safe.length - 1) return null;
          const px = left + (i / Math.max(1, safe.length - 1)) * w;
          return <text key={d.day || i} x={px} y={bottom + 15} textAnchor="middle" fontSize="9" fill={theme.muted}>{d.day}</text>;
        })}
      </svg>
      <div style={{ marginTop: 6, fontSize: 12, color: theme.muted, textAlign: 'right' }}>{isSample ? '※サンプル表示' : '※Intervals.icu 連携中'}</div>
    </div>
  );
}

function BrandBadge({ size = 40, borderRadius = 12 }) {
  const [imgOk, setImgOk] = useState(true);
  if (imgOk) {
    return (
      <img
        src="/apple-touch-icon.png"
        alt="Team100mile"
        onError={() => setImgOk(false)}
        style={{
          width: size,
          height: size,
          borderRadius,
          objectFit: 'cover',
          flexShrink: 0,
          display: 'block',
        }}
      />
    );
  }
  return (
    <div
      style={{
        minWidth: size + 12,
        height: size,
        padding: '0 10px',
        borderRadius,
        background: 'linear-gradient(135deg,#0d9488,#06b6d4)',
        color: '#fff',
        fontWeight: 800,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 12,
        flexShrink: 0,
      }}
    >
      T100M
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
  const [levelProfile, setLevelProfile] = useState(null);
  const [recentActivities, setRecentActivities] = useState([]);
  const [selectedActivityId, setSelectedActivityId] = useState('');
  const [selectedActivityDetail, setSelectedActivityDetail] = useState(null);
  const [activityDetailLoading, setActivityDetailLoading] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showFeedbackBox, setShowFeedbackBox] = useState(false);
  const [input, setInput] = useState('');
  const [feelingsFeedback, setFeelingsFeedback] = useState('');
  const [noteContext, setNoteContext] = useState('');
  const [raceContext, setRaceContext] = useState('');
  const [attachedLogs, setAttachedLogs] = useState([]);
  const [selectedLogId, setSelectedLogId] = useState('');
  const [logError, setLogError] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [loading, setLoading] = useState(false);
  const [reports, setReports] = useState([WELCOME_REPORT]);
  const [isMobile, setIsMobile] = useState(false);
  const detailAbortRef = useRef(null);
  const t = THEMES[themeMode];

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const loadUserData = useCallback(async (user) => {
    if (!supabase || !user) return;
    const { data: pref } = await supabase.from('user_preferences').select('*').eq('user_id', user.id).maybeSingle();
    if (pref) {
      if (pref.theme === 'light' || pref.theme === 'dark') setThemeMode(pref.theme);
      if (pref.mode === 'balanced' || pref.mode === 'strict') setMode(pref.mode);
      if (pref.intervals_athlete_id) setIntervalsAthleteId(pref.intervals_athlete_id);
      if (pref.gemini_key) setApiKey(pref.gemini_key);
      if (pref.intervals_api_key) setIntervalsApiKey(pref.intervals_api_key);
    }
    const { data: rows } = await supabase.from('coach_reports').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(30);
    if (rows?.length) setReports(rows.map((r) => ({ id: String(r.id), tab: r.tab || 'coach', title: r.title || 'Coach Briefing', meta: r.meta || '', query: r.query || '', text: r.text || '', isError: Boolean(r.is_error) })));
  }, []);

  useEffect(() => {
    setThemeMode(localStorage.getItem(STORAGE_KEYS.theme) === 'dark' ? 'dark' : 'light');
    setMode(localStorage.getItem(STORAGE_KEYS.mode) === 'strict' ? 'strict' : 'balanced');
    setApiKey(localStorage.getItem(STORAGE_KEYS.geminiKey) || '');
    setIntervalsAthleteId(localStorage.getItem(STORAGE_KEYS.intervalsAthleteId) || '');
    setIntervalsApiKey(localStorage.getItem(STORAGE_KEYS.intervalsApiKey) || '');
    try { const h = JSON.parse(localStorage.getItem(STORAGE_KEYS.history) || '[]'); if (h.length) setReports(h); } catch {}
    try { const s = JSON.parse(localStorage.getItem(STORAGE_KEYS.loadSeries) || '[]'); if (s.length) setLoadSeries(s); } catch {}
    try { const p = JSON.parse(localStorage.getItem(STORAGE_KEYS.periodStats) || 'null'); if (p?.thisWeek) setPeriodStats(p); } catch {}
    try { const lp = JSON.parse(localStorage.getItem(STORAGE_KEYS.levelProfile) || 'null'); if (lp?.label) setLevelProfile(lp); } catch {}
    try { const ra = JSON.parse(localStorage.getItem(STORAGE_KEYS.recentActivities) || '[]'); if (ra.length) setRecentActivities(ra); } catch {}
    if (!supabase) { setAuthChecking(false); return; }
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

  useEffect(() => {
    return () => {
      if (detailAbortRef.current) detailAbortRef.current.abort();
    };
  }, []);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    if (!supabase) { setAuthError('Supabase の環境変数が未設定です。'); return; }
    const email = authEmail.trim().toLowerCase();
    if (!email || !authPassword) { setAuthError('メールアドレスとパスワードを入力してください。'); return; }
    setAuthLoading(true); setAuthError(''); setAuthMessage('');
    try {
      if (authMode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email, password: authPassword });
        if (error) throw error;
        if (data.user && !data.session) setAuthMessage('確認メールを送信しました。メール内のリンクからログインしてください。');
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password: authPassword });
        if (error) throw error;
        if (data.user) {
          const { data: allowed, error: allowErr } = await supabase.from('allowed_members').select('email').eq('email', email).maybeSingle();
          if (allowErr) throw allowErr;
          if (!allowed) {
            await supabase.auth.signOut();
            throw new Error('このメールアドレスは利用許可リストに登録されていません。');
          }
        }
      }
    } catch (err) { setAuthError(err.message || '認証に失敗しました。'); } finally { setAuthLoading(false); }
  };

  const saveSettings = async () => {
    localStorage.setItem(STORAGE_KEYS.geminiKey, apiKey.trim());
    localStorage.setItem(STORAGE_KEYS.intervalsAthleteId, intervalsAthleteId.trim());
    localStorage.setItem(STORAGE_KEYS.intervalsApiKey, intervalsApiKey.trim());
    if (supabase && session?.user) {
      await supabase.from('user_preferences').upsert({ user_id: session.user.id, theme: themeMode, mode, intervals_athlete_id: intervalsAthleteId.trim(), gemini_key: apiKey.trim(), intervals_api_key: intervalsApiKey.trim(), updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    }
    setShowSettings(false);
  };

  const clearHistory = async () => {
    setReports([WELCOME_REPORT]);
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify([WELCOME_REPORT]));
    if (supabase && session?.user) await supabase.from('coach_reports').delete().eq('user_id', session.user.id);
  };

  const clearIntervals = async () => {
    setIntervalsAthleteId(''); setIntervalsApiKey(''); setLoadSeries([]); setPeriodStats(null); setLevelProfile(null);
    setRecentActivities([]); setSelectedActivityId(''); setSelectedActivityDetail(null);
    localStorage.removeItem(STORAGE_KEYS.intervalsAthleteId); localStorage.removeItem(STORAGE_KEYS.intervalsApiKey);
    localStorage.removeItem(STORAGE_KEYS.loadSeries); localStorage.removeItem(STORAGE_KEYS.periodStats);
    localStorage.removeItem(STORAGE_KEYS.levelProfile); localStorage.removeItem(STORAGE_KEYS.recentActivities);
    if (supabase && session?.user) {
      await supabase.from('user_preferences').upsert({ user_id: session.user.id, theme: themeMode, mode, intervals_athlete_id: '', gemini_key: apiKey.trim(), intervals_api_key: '', updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    }
  };

  const handleCopy = async (id, text) => {
    try { await navigator.clipboard.writeText(text); setCopiedId(id); setTimeout(() => setCopiedId(''), 1500); } catch {}
  };

  const handleFileAttach = async (e) => {
    const files = Array.from(e.target.files || []);
    const parsed = [];
    const errors = [];

    for (const file of files) {
      const lower = file.name.toLowerCase();
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      try {
        if (lower.endsWith('.fit')) {
          const buf = await file.arrayBuffer();
          const res = await parseFitFull(buf, file.name);
          parsed.push({ id, fileName: file.name, ...res });
        } else if (lower.endsWith('.tcx')) {
          const raw = await file.text();
          const res = parseTcxFull(raw, file.name);
          parsed.push({ id, fileName: file.name, ...res });
        } else if (lower.endsWith('.gpx')) {
          const raw = await file.text();
          const res = parseGpxFull(raw, file.name);
          parsed.push({ id, fileName: file.name, ...res });
        } else {
          errors.push(`${file.name}: 対応外形式です（.fit / .tcx / .gpx のみ対応）`);
        }
      } catch (err) {
        errors.push(`${file.name}: ${err?.message || '読み込み失敗'}`);
      }
    }

    setLogError(errors.join(' / '));
    if (parsed.length) {
      setAttachedLogs((prev) => {
        const next = [...prev, ...parsed].slice(0, 6);
        setSelectedLogId(next[next.length - 1].id);
        return next;
      });
    }
    e.target.value = '';
  };

  const handleRemoveLog = (id) => {
    setAttachedLogs((prev) => {
      const next = prev.filter((x) => x.id !== id);
      if (selectedLogId === id) setSelectedLogId(next[0]?.id || '');
      return next;
    });
  };

  const fetchActivityDetail = async (activityId) => {
    if (!activityId) {
      setSelectedActivityDetail(null);
      return;
    }
    if (!GAS_URL || !intervalsAthleteId.trim() || !intervalsApiKey.trim()) return;

    if (detailAbortRef.current) {
      detailAbortRef.current.abort();
    }
    const controller = new AbortController();
    detailAbortRef.current = controller;
    const timer = setTimeout(() => controller.abort(), 18000);

    setActivityDetailLoading(true);
    try {
      const res = await fetch(GAS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        signal: controller.signal,
        body: JSON.stringify({
          action: 'activity_detail',
          activityId,
          expandFullSplits: false,
          intervalsAthleteId: intervalsAthleteId.trim(),
          intervalsApiKey: intervalsApiKey.trim(),
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.selectedActivityDetail) {
        setSelectedActivityDetail(data.selectedActivityDetail);
      } else if (data.error) {
        setSelectedActivityDetail({ id: activityId, error: data.error, text: data.error });
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        if (detailAbortRef.current === controller) {
          setSelectedActivityDetail({
            id: activityId,
            error: 'timeout',
            text: '取得に時間がかかっています（18秒）。別のワークアウトを選ぶか、少し時間をおいて再選択してください。',
          });
        }
      } else {
        setSelectedActivityDetail({
          id: activityId,
          error: 'network',
          text: `通信エラー: ${err?.message || err}`,
        });
      }
    } finally {
      clearTimeout(timer);
      if (detailAbortRef.current === controller) {
        detailAbortRef.current = null;
        setActivityDetailLoading(false);
      }
    }
  };

  const handleSelectActivity = async (activityId) => {
    setSelectedActivityId(activityId);
    await fetchActivityDetail(activityId);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || loading) return;
    if (!apiKey.trim()) { setShowSettings(true); return; }
    setLoading(true);
    try {
      const feedbackBlock = feelingsFeedback.trim() ? `【練習後・現在の身体感覚フィードバック】\n${feelingsFeedback.trim()}` : '';
      const logBlock = attachedLogs.length ? '【添付ログ】\n' + attachedLogs.map((x) => x.compactText).join('\n') : '';
      const msg = [trimmed, feedbackBlock, logBlock, noteContext.trim(), raceContext.trim()].filter(Boolean).join('\n\n');
      const res = await fetch(GAS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'coach',
          tab: activeTab,
          selectedActivityId: activeTab === 'condition' ? selectedActivityId : '',
          expandFullSplits: false,
          message: msg,
          apiKey: apiKey.trim(),
          mode,
          intervalsAthleteId: intervalsAthleteId.trim(),
          intervalsApiKey: intervalsApiKey.trim(),
          tcxSummaries: attachedLogs.map((x) => x.summary),
        }),
      });
      const data = await res.json();
      if (data.loadSeries?.length) { setLoadSeries(data.loadSeries); localStorage.setItem(STORAGE_KEYS.loadSeries, JSON.stringify(data.loadSeries)); }
      if (data.periodStats) { setPeriodStats(data.periodStats); localStorage.setItem(STORAGE_KEYS.periodStats, JSON.stringify(data.periodStats)); }
      if (data.athleteLevelProfile) { setLevelProfile(data.athleteLevelProfile); localStorage.setItem(STORAGE_KEYS.levelProfile, JSON.stringify(data.athleteLevelProfile)); }
      if (Array.isArray(data.recentActivities)) {
        setRecentActivities(data.recentActivities);
        localStorage.setItem(STORAGE_KEYS.recentActivities, JSON.stringify(data.recentActivities));
      }
      if (data.selectedActivityDetail) setSelectedActivityDetail(data.selectedActivityDetail);
      const metaParts = [
        new Date().toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }),
        data.modelUsed ? data.modelUsed : '',
        data.rssSearchUsed ? `RSS参考${data.rssSite ? `(${data.rssSite})` : ''}` : '',
      ].filter(Boolean);
      const item = { id: String(Date.now()), tab: activeTab, title: 'Coach Briefing', meta: metaParts.join(' · '), query: trimmed, text: data.error ? `エラー: ${data.error}` : data.reply, isError: Boolean(data.error) };
      const next = [item, ...reports].slice(0, 30);
      setReports(next); localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(next));
      if (supabase && session?.user) await supabase.from('coach_reports').insert({ user_id: session.user.id, tab: item.tab, title: item.title, meta: item.meta, query: item.query, text: item.text, is_error: item.isError });
      setInput('');
    } catch (err) {
      const item = {
        id: String(Date.now()),
        tab: activeTab,
        title: 'Coach Briefing',
        meta: 'Error',
        query: trimmed,
        text: `エラー: ${err?.message || '通信に失敗しました。'}`,
        isError: true,
      };
      setReports((prev) => [item, ...prev].slice(0, 30));
    } finally { setLoading(false); }
  };

  if (authChecking) return <div style={{ minHeight: '100vh', background: t.bg, color: t.muted, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>読み込み中...</div>;
  if (supabase && !session) {
    return (
      <div style={{ minHeight: '100vh', background: t.bg, color: t.text, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, overflowX: 'clip' }}>
        <form onSubmit={handleAuthSubmit} style={{ width: '100%', maxWidth: 400, padding: 24, borderRadius: 16, background: t.card, color: t.text, border: `1px solid ${t.border}`, boxShadow: t.shadow, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            <BrandBadge size={42} borderRadius={10} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 16, color: t.text }}>Team100mile</div>
              <div style={{ fontSize: 12, color: t.muted }}>メンバー限定ログイン</div>
            </div>
          </div>
          <input type="email" value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} placeholder="メールアドレス" required style={{ padding: '11px 12px', borderRadius: 10, border: `1px solid ${t.border}`, background: t.inputBg, color: t.text, fontSize: 16 }} />
          <input type="password" value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} placeholder="パスワード（6文字以上）" required style={{ padding: '11px 12px', borderRadius: 10, border: `1px solid ${t.border}`, background: t.inputBg, color: t.text, fontSize: 16 }} />
          {authError && <div style={{ color: t.errorText, background: t.errorBg, border: `1px solid ${t.errorBorder}`, padding: '8px 10px', borderRadius: 8, fontSize: 12 }}>{authError}</div>}
          {authMessage && <div style={{ color: t.badgeOkText, background: t.badgeOkBg, border: `1px solid ${t.badgeOkBorder}`, padding: '8px 10px', borderRadius: 8, fontSize: 12 }}>{authMessage}</div>}
          <button type="submit" disabled={authLoading} style={{ padding: 12, background: t.accent, color: t.accentText, border: 'none', borderRadius: 10, fontWeight: 700, cursor: 'pointer', fontSize: 15 }}>{authLoading ? '処理中...' : authMode === 'login' ? 'ログイン' : '新規登録'}</button>
          <button type="button" onClick={() => { setAuthMode((m) => (m === 'login' ? 'signup' : 'login')); setAuthError(''); setAuthMessage(''); }} style={{ background: 'none', border: 'none', color: t.accent, cursor: 'pointer', fontSize: 13 }}>{authMode === 'login' ? '初回利用の方（新規登録）はこちら' : 'すでにアカウントをお持ちの方（ログイン）'}</button>
        </form>
      </div>
    );
  }

  const isIntervalsLinked = Boolean(intervalsAthleteId.trim() && intervalsApiKey.trim());
  const activeLog = attachedLogs.find((x) => x.id === selectedLogId) || attachedLogs[0] || null;

  const filteredReports = reports.filter((r) => activeTab === 'coach' || r.tab === activeTab || r.id === 'welcome');
  const latestReport = filteredReports[0] || null;
  const pastReports = filteredReports.slice(1);

  const renderReportCard = (r, isLatest = false) => (
    <article
      key={r.id}
      style={{
        padding: isLatest && isMobile ? 16 : 18,
        borderRadius: 16,
        background: r.isError ? t.errorBg : t.card,
        border: `1px solid ${r.isError ? t.errorBorder : isLatest && isMobile ? t.accent : t.border}`,
        boxShadow: t.shadow,
        minWidth: 0,
        overflowWrap: 'anywhere',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
        <div style={{ fontWeight: 700, color: r.isError ? t.errorText : t.accent, minWidth: 0, fontSize: 15 }}>
          {r.title} <span style={{ fontSize: 12, color: t.muted, fontWeight: 400 }}>{r.meta}</span>
        </div>
        <button type="button" onClick={() => handleCopy(r.id, r.text)} style={{ padding: '4px 10px', borderRadius: 8, border: `1px solid ${t.border}`, background: t.subBg, color: t.text, fontSize: 12, cursor: 'pointer', flexShrink: 0 }}>
          {copiedId === r.id ? 'コピー済' : 'コピー'}
        </button>
      </div>
      {r.query && <div style={{ fontSize: 13, color: t.muted, marginBottom: 10, paddingBottom: 8, borderBottom: `1px solid ${t.border}` }}>Q: {r.query}</div>}
      <div style={{ fontSize: 15, lineHeight: 1.75, color: r.isError ? t.errorText : t.text }}>{renderFormattedText(r.text, t)}</div>
    </article>
  );

  const statsAside = (
    <aside style={{ padding: 16, borderRadius: 16, background: t.card, border: `1px solid ${t.border}`, boxShadow: t.shadow, minWidth: 0 }}>
      <div style={{ fontWeight: 700, marginBottom: 10, fontSize: 15 }}>Training Load</div>
      <LoadChart series={loadSeries} theme={t} isSample={!loadSeries.length} />
      <PeriodStatsPanel stats={periodStats} levelProfile={levelProfile} theme={t} />
    </aside>
  );

  return (
    <div style={{ minHeight: '100vh', background: t.bg, color: t.text, padding: '16px 12px', overflowX: 'clip' }}>
      <div style={{ maxWidth: 1080, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
        <header style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '14px 18px', borderRadius: 16, background: t.card, border: `1px solid ${t.border}`, boxShadow: t.shadow }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: '1 1 240px' }}>
            <BrandBadge size={42} borderRadius={12} />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 16 }}>Team100mile</strong>
                <span style={{ fontSize: 12, padding: '2px 10px', borderRadius: 999, background: isIntervalsLinked ? t.badgeOkBg : t.badgeOffBg, color: isIntervalsLinked ? t.badgeOkText : t.badgeOffText, border: `1px solid ${isIntervalsLinked ? t.badgeOkBorder : t.badgeOffBorder}` }}>
                  {isIntervalsLinked ? `Intervals: ${intervalsAthleteId.trim()}` : '未連携'}
                </span>
              </div>
              <div style={{ fontSize: 12, color: t.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{session?.user?.email || 'Private AI Coach'}</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', borderRadius: 10, border: `1px solid ${t.border}`, overflow: 'hidden' }}>
              {[['balanced', 'バランス'], ['strict', '厳格']].map(([id, label]) => (
                <button key={id} type="button" onClick={() => setMode(id)} style={{ padding: '7px 10px', border: 'none', background: mode === id ? t.accent : t.subBg, color: mode === id ? t.accentText : t.text, fontSize: 13, fontWeight: mode === id ? 700 : 500, cursor: 'pointer' }}>{label}</button>
              ))}
            </div>
            <button type="button" onClick={() => setThemeMode((m) => (m === 'light' ? 'dark' : 'light'))} style={{ padding: '7px 11px', borderRadius: 10, border: `1px solid ${t.border}`, background: t.subBg, color: t.text, fontSize: 13, cursor: 'pointer' }}>{themeMode === 'light' ? '🌙' : '☀️'}</button>
            <button type="button" onClick={() => setShowSettings((v) => !v)} style={{ padding: '7px 13px', borderRadius: 10, border: `1px solid ${t.border}`, background: t.subBg, color: t.text, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>{showSettings ? '閉じる' : '設定'}</button>
            <button type="button" onClick={async () => { await supabase?.auth.signOut(); setSession(null); }} style={{ padding: '7px 11px', borderRadius: 10, border: `1px solid ${t.border}`, background: t.subBg, color: t.muted, fontSize: 13, cursor: 'pointer' }}>ログアウト</button>
          </div>
        </header>

        {showSettings && (
          <section style={{ padding: 16, borderRadius: 16, background: t.card, border: `1px solid ${t.border}`, boxShadow: t.shadow, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 13, color: t.muted }}>APIキー・連携設定</span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" onClick={clearHistory} style={{ padding: '5px 10px', borderRadius: 8, border: `1px solid ${t.border}`, background: t.subBg, color: t.muted, fontSize: 12, cursor: 'pointer' }}>履歴クリア</button>
                <button type="button" onClick={clearIntervals} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid rgba(244,63,94,0.35)', background: 'rgba(244,63,94,0.08)', color: '#e11d48', fontSize: 12, cursor: 'pointer' }}>Intervalsクリア</button>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: t.muted }}>
                Gemini API Key（必須）
                <input type="password" autoComplete="new-password" name="t100m_gemini_key" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="AIza..." style={{ padding: '10px 12px', borderRadius: 10, border: `1px solid ${t.border}`, background: t.inputBg, color: t.text, fontSize: 16 }} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: t.muted }}>
                Intervals Athlete ID
                <input type="text" autoComplete="off" name="t100m_athlete_id" value={intervalsAthleteId} onChange={(e) => setIntervalsAthleteId(e.target.value)} placeholder="例: i568972" style={{ padding: '10px 12px', borderRadius: 10, border: `1px solid ${t.border}`, background: t.inputBg, color: t.text, fontSize: 16 }} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: t.muted }}>
                Intervals API Key（任意）
                <input type="password" autoComplete="new-password" name="t100m_intervals_key" value={intervalsApiKey} onChange={(e) => setIntervalsApiKey(e.target.value)} placeholder="API Key" style={{ padding: '10px 12px', borderRadius: 10, border: `1px solid ${t.border}`, background: t.inputBg, color: t.text, fontSize: 16 }} />
              </label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" onClick={saveSettings} style={{ padding: '9px 18px', background: t.accent, color: t.accentText, border: 'none', borderRadius: 10, fontWeight: 700, cursor: 'pointer', fontSize: 14 }}>保存</button>
            </div>
          </section>
        )}

        <nav style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : 'repeat(auto-fit,minmax(180px,1fr))', gap: 10 }}>
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} style={{ padding: '12px 14px', borderRadius: 14, border: `1px solid ${active ? t.accent : t.border}`, background: active ? t.accent : t.card, color: active ? t.accentText : t.text, textAlign: 'left', cursor: 'pointer', boxShadow: t.shadow, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{tab.label}</div>
                <div style={{ fontSize: 12, opacity: active ? 0.9 : 0.7, marginTop: 2 }}>{tab.desc}</div>
              </button>
            );
          })}
        </nav>

        <main style={{ display: 'grid', gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'minmax(0,1.7fr) minmax(290px,1fr)', gap: 14, alignItems: 'start', minWidth: 0 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
            {activeTab === 'log' && (
              <div style={{ padding: 14, borderRadius: 16, background: t.card, border: `1px solid ${t.border}`, boxShadow: t.shadow, display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
                <input type="file" accept=".fit,.tcx,.gpx" multiple onChange={handleFileAttach} style={{ maxWidth: '100%', fontSize: 14 }} />
                {logError && (
                  <div style={{ padding: '8px 10px', borderRadius: 8, border: `1px solid ${t.errorBorder}`, background: t.errorBg, color: t.errorText, fontSize: 12 }}>
                    {logError}
                  </div>
                )}
                {activeLog && (
                  <>
                    <MapErrorBoundary resetKey={activeLog.id} theme={t}>
                      <LeafletRouteMap coords={activeLog.coords} theme={t} />
                    </MapErrorBoundary>
                    <ActivityMetricsChart
                      logs={attachedLogs}
                      activeLogId={activeLog.id}
                      onSelectLog={setSelectedLogId}
                      onRemoveLog={handleRemoveLog}
                      theme={t}
                    />
                  </>
                )}
                <textarea value={noteContext} onChange={(e) => setNoteContext(e.target.value)} placeholder="ログメモ" rows={2} style={{ padding: 10, borderRadius: 10, border: `1px solid ${t.border}`, background: t.inputBg, color: t.text, width: '100%', boxSizing: 'border-box', fontSize: 16 }} />
              </div>
            )}
            {activeTab === 'race' && <textarea value={raceContext} onChange={(e) => setRaceContext(e.target.value)} placeholder="レース計画メモ" rows={3} style={{ padding: 12, borderRadius: 12, border: `1px solid ${t.border}`, background: t.inputBg, color: t.text, width: '100%', boxSizing: 'border-box', fontSize: 16 }} />}

            {activeTab === 'condition' && recentActivities.length > 0 && (
              <div style={{ padding: '12px 14px', borderRadius: 14, background: t.card, border: `1px solid ${t.border}`, boxShadow: t.shadow, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 13 }}>
                  <label style={{ color: t.muted, fontWeight: 600 }}>詳細評価するワークアウト:</label>
                  <select
                    value={selectedActivityId}
                    onChange={(e) => handleSelectActivity(e.target.value)}
                    style={{ flex: '1 1 200px', minWidth: 0, width: isMobile ? '100%' : 'auto', padding: '8px 10px', borderRadius: 8, border: `1px solid ${t.border}`, background: t.inputBg, color: t.text, fontSize: 16 }}
                  >
                    <option value="">（選択なし・直近12件サマリーのみ）</option>
                    {recentActivities.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.date} | {a.name} ({a.distKm}km / D+{a.elevM}m)
                      </option>
                    ))}
                  </select>
                  {activityDetailLoading && <span style={{ color: t.accent, fontSize: 12 }}>再取得中...</span>}
                </div>
                {selectedActivityDetail?.isLongRun && (
                  <div style={{ fontSize: 12, color: t.accent, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span>30km超のロング走です。FIT/TCX/GPXの完全な生データ検証は「ログ解析」タブをご利用ください。</span>
                    <button type="button" onClick={() => setActiveTab('log')} style={{ padding: '3px 9px', borderRadius: 6, border: `1px solid ${t.accent}`, background: 'transparent', color: t.accent, fontSize: 12, cursor: 'pointer' }}>ログ解析へ</button>
                  </div>
                )}
                {selectedActivityDetail?.text && (
                  <pre style={{ margin: 0, padding: 10, borderRadius: 10, background: t.subBg, border: `1px solid ${t.border}`, fontSize: 12, lineHeight: 1.5, color: t.text, maxHeight: 200, overflow: 'auto', whiteSpace: 'pre-wrap' }}>
                    {selectedActivityDetail.text}
                  </pre>
                )}
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12, borderRadius: 16, background: t.card, border: `1px solid ${t.border}`, boxShadow: t.shadow, minWidth: 0 }}>
              <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: 8, minWidth: 0 }}>
                <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="相談・練習の狙いや振り返りを入力..." style={{ flex: 1, minWidth: 0, padding: '11px 12px', borderRadius: 10, border: `1px solid ${t.border}`, background: t.inputBg, color: t.text, fontSize: 16 }} />
                <button type="button" onClick={() => setShowFeedbackBox((v) => !v)} style={{ padding: '11px 12px', borderRadius: 10, border: `1px solid ${feelingsFeedback.trim() ? t.accent : t.border}`, background: t.subBg, color: feelingsFeedback.trim() ? t.accent : t.text, fontSize: 13, fontWeight: 600, cursor: 'pointer', flexShrink: 0 }}>
                  {showFeedbackBox ? '感覚メモ閉じる' : feelingsFeedback.trim() ? '感覚メモ済' : '感覚メモ'}
                </button>
                <button type="submit" disabled={loading} style={{ padding: '11px 18px', background: t.accent, color: t.accentText, border: 'none', borderRadius: 10, fontWeight: 700, cursor: 'pointer', flexShrink: 0, fontSize: 15 }}>{loading ? '分析中...' : '相談する'}</button>
              </div>
              {showFeedbackBox && (
                <textarea
                  value={feelingsFeedback}
                  onChange={(e) => setFeelingsFeedback(e.target.value)}
                  placeholder="練習後・現在の身体感覚（例：ふくらはぎの張り、心拍の戻り、睡眠、胃腸、RPEなど）"
                  rows={2}
                  style={{ padding: '9px 11px', borderRadius: 10, border: `1px solid ${t.border}`, background: t.inputBg, color: t.text, width: '100%', boxSizing: 'border-box', fontSize: 16 }}
                />
              )}
            </form>

            {/* モバイル: 最新回答 → グラフ/週月累計 → 過去履歴 */}
            {isMobile ? (
              <>
                {latestReport && renderReportCard(latestReport, true)}
                {statsAside}
                {pastReports.length > 0 && (
                  <section style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: t.muted, paddingLeft: 4 }}>過去の会話履歴</div>
                    {pastReports.map((r) => renderReportCard(r, false))}
                  </section>
                )}
              </>
            ) : (
              filteredReports.map((r, idx) => renderReportCard(r, idx === 0))
            )}
          </div>

          {!isMobile && statsAside}
        </main>
      </div>
    </div>
  );
}
