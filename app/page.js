'use client';

import { useEffect, useState } from 'react';

const GAS_URL = process.env.NEXT_PUBLIC_GAS_URL || '';

const STORAGE_KEYS = {
  geminiKey: 'team100mile_gemini_key',
  intervalsAthleteId: 'team100mile_intervals_athlete_id',
  intervalsApiKey: 'team100mile_intervals_api_key',
  theme: 'team100mile_theme',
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
  },
};

function renderFormattedText(text, theme) {
  const lines = String(text || '').split('\n');

  const formatInline = (line) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={i} style={{ color: theme.text, fontWeight: 700 }}>
            {part.slice(2, -2)}
          </strong>
        );
      }
      return part;
    });
  };

  return lines.map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={idx} style={{ height: 8 }} />;
    if (trimmed === '---') {
      return <hr key={idx} style={{ border: 'none', borderTop: `1px solid ${theme.border}`, margin: '12px 0' }} />;
    }
    if (trimmed.startsWith('### ')) {
      return (
        <h3 key={idx} style={{ fontSize: 15, fontWeight: 700, color: theme.accent, margin: '14px 0 6px' }}>
          {formatInline(trimmed.slice(4))}
        </h3>
      );
    }
    if (trimmed.startsWith('## ')) {
      return (
        <h2 key={idx} style={{ fontSize: 16, fontWeight: 700, color: theme.text, margin: '16px 0 6px' }}>
          {formatInline(trimmed.slice(3))}
        </h2>
      );
    }
    if (trimmed.startsWith('* ') || trimmed.startsWith('- ')) {
      return (
        <div key={idx} style={{ display: 'flex', gap: 8, marginLeft: 4, marginBottom: 4 }}>
          <span style={{ color: theme.accent }}>•</span>
          <span>{formatInline(trimmed.slice(2))}</span>
        </div>
      );
    }
    return (
      <div key={idx} style={{ marginBottom: 4 }}>
        {formatInline(line)}
      </div>
    );
  });
}

export default function Home() {
  const [themeMode, setThemeMode] = useState('light');
  const [apiKey, setApiKey] = useState('');
  const [intervalsAthleteId, setIntervalsAthleteId] = useState('');
  const [intervalsApiKey, setIntervalsApiKey] = useState('');

  const [showSettings, setShowSettings] = useState(false);
  const [showNote, setShowNote] = useState(false);
  const [input, setInput] = useState('');
  const [noteContext, setNoteContext] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState('');
  const [reports, setReports] = useState([
    {
      id: 'welcome',
      title: 'Briefing',
      meta: 'Ready',
      query: '',
      text: '右上の「連携・API設定」からGemini APIキーを設定してください。Intervals.icuのAthlete IDとAPIキーを入れると、あなたのコンディションを反映したブリーフィングを作成します。',
      isError: false,
    },
  ]);

  useEffect(() => {
    const savedTheme = localStorage.getItem(STORAGE_KEYS.theme);
    if (savedTheme === 'light' || savedTheme === 'dark') {
      setThemeMode(savedTheme);
    }
    const savedGemini = localStorage.getItem(STORAGE_KEYS.geminiKey) || '';
    const savedAthleteId = localStorage.getItem(STORAGE_KEYS.intervalsAthleteId) || '';
    const savedIntervalsKey = localStorage.getItem(STORAGE_KEYS.intervalsApiKey) || '';

    setApiKey(savedGemini);
    setIntervalsAthleteId(savedAthleteId);
    setIntervalsApiKey(savedIntervalsKey);

    if (!savedGemini) setShowSettings(true);
  }, []);

  const t = THEMES[themeMode];
  const isIntervalsLinked = Boolean(intervalsAthleteId.trim() && intervalsApiKey.trim());

  const toggleTheme = () => {
    const next = themeMode === 'light' ? 'dark' : 'light';
    setThemeMode(next);
    localStorage.setItem(STORAGE_KEYS.theme, next);
  };

  const saveSettings = () => {
    localStorage.setItem(STORAGE_KEYS.geminiKey, apiKey.trim());
    localStorage.setItem(STORAGE_KEYS.intervalsAthleteId, intervalsAthleteId.trim());
    localStorage.setItem(STORAGE_KEYS.intervalsApiKey, intervalsApiKey.trim());
    setShowSettings(false);
  };

  const clearIntervalsSettings = () => {
    setIntervalsAthleteId('');
    setIntervalsApiKey('');
    localStorage.removeItem(STORAGE_KEYS.intervalsAthleteId);
    localStorage.removeItem(STORAGE_KEYS.intervalsApiKey);
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 1500);
    } catch {
      // ignore
    }
  };

  const handleFileAttach = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.gpx') || lower.endsWith('.tcx') || lower.endsWith('.csv') || lower.endsWith('.txt')) {
      const raw = await file.text();
      const snippet = raw.slice(0, 2500);
      setNoteContext((prev) =>
        [prev.trim(), `[${file.name}]\n${snippet}`].filter(Boolean).join('\n\n')
      );
    } else {
      setNoteContext((prev) =>
        [prev.trim(), `[ファイル: ${file.name}]`].filter(Boolean).join('\n\n')
      );
    }
    setShowNote(true);
    e.target.value = '';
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
      setReports((prev) => [
        {
          id: String(Date.now()),
          title: 'Config Error',
          meta: 'ENV',
          query: trimmed,
          text: 'Vercelの環境変数 NEXT_PUBLIC_GAS_URL が未設定です。',
          isError: true,
        },
        ...prev,
      ]);
      return;
    }

    const combinedMessage = noteContext.trim()
      ? `${trimmed}\n\n【補足メモ・ログ抜粋】\n${noteContext.trim()}`
      : trimmed;

    setLoading(true);
    const nowLabel = new Date().toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });

    try {
      const res = await fetch(GAS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          message: combinedMessage,
          apiKey: apiKey.trim(),
          intervalsAthleteId: intervalsAthleteId.trim(),
          intervalsApiKey: intervalsApiKey.trim(),
        }),
      });
      const data = await res.json();
      const isError = Boolean(data.error);
      const replyText = isError ? `エラー: ${data.error}` : data.reply || '応答が空でした。';

      setReports((prev) => [
        {
          id: String(Date.now()),
          title: isIntervalsLinked ? 'Personal Briefing' : 'Team Knowledge Briefing',
          meta: nowLabel,
          query: trimmed,
          text: replyText,
          isError,
        },
        ...prev,
      ]);
      setInput('');
    } catch (err) {
      setReports((prev) => [
        {
          id: String(Date.now()),
          title: 'Network Error',
          meta: nowLabel,
          query: trimmed,
          text: `通信エラー: ${err.message}`,
          isError: true,
        },
        ...prev,
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: t.bg,
        color: t.text,
        fontFamily: 'system-ui, -apple-system, sans-serif',
        padding: '24px 16px',
        transition: 'background 0.2s, color 0.2s',
      }}
    >
      <div style={{ maxWidth: 920, margin: '0 auto' }}>
        <header
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '16px 20px',
            borderRadius: 16,
            border: `1px solid ${t.border}`,
            background: t.card,
            boxShadow: t.shadow,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                background: 'linear-gradient(135deg, #0d9488, #06b6d4)',
                color: '#ffffff',
                fontWeight: 800,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 13,
              }}
            >
              100M
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 700, fontSize: 16, color: t.text }}>Team100mile</span>
                <span
                  style={{
                    fontSize: 11,
                    padding: '2px 10px',
                    borderRadius: 999,
                    background: isIntervalsLinked ? t.badgeOkBg : t.badgeOffBg,
                    color: isIntervalsLinked ? t.badgeOkText : t.badgeOffText,
                    border: `1px solid ${isIntervalsLinked ? t.badgeOkBorder : t.badgeOffBorder}`,
                  }}
                >
                  {isIntervalsLinked ? `Intervals: ${intervalsAthleteId.trim()}` : 'Intervals: 未連携'}
                </span>
              </div>
              <div style={{ fontSize: 12, color: t.muted }}>Team Know-How & Individual Telemetry</div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button
              type="button"
              onClick={toggleTheme}
              title="テーマ切替"
              style={{
                padding: '8px 12px',
                borderRadius: 10,
                border: `1px solid ${t.border}`,
                background: t.subBg,
                color: t.text,
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              {themeMode === 'light' ? '🌙 ダーク' : '☀️ ライト'}
            </button>
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              style={{
                padding: '8px 14px',
                borderRadius: 10,
                border: `1px solid ${t.border}`,
                background: t.subBg,
                color: t.text,
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {showSettings ? '閉じる' : '連携・API設定'}
            </button>
          </div>
        </header>

        {showSettings && (
          <section
            style={{
              marginTop: 12,
              padding: 18,
              borderRadius: 16,
              border: `1px solid ${t.border}`,
              background: t.card,
              boxShadow: t.shadow,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <div style={{ fontSize: 13, color: t.muted }}>
                認証情報はブラウザの localStorage にのみ保存されます。
              </div>
              <button
                type="button"
                onClick={clearIntervalsSettings}
                style={{
                  padding: '6px 10px',
                  borderRadius: 8,
                  border: '1px solid rgba(244,63,94,0.35)',
                  background: 'rgba(244,63,94,0.08)',
                  color: '#e11d48',
                  fontSize: 12,
                  cursor: 'pointer',
                }}
              >
                Intervals連携をクリア
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Gemini API Key（必須）"
                style={{ padding: '10px 12px', borderRadius: 10, border: `1px solid ${t.border}`, background: t.inputBg, color: t.text }}
              />
              <input
                type="text"
                value={intervalsAthleteId}
                onChange={(e) => setIntervalsAthleteId(e.target.value)}
                placeholder="Intervals Athlete ID（例: i568972）"
                style={{ padding: '10px 12px', borderRadius: 10, border: `1px solid ${t.border}`, background: t.inputBg, color: t.text }}
              />
              <input
                type="password"
                value={intervalsApiKey}
                onChange={(e) => setIntervalsApiKey(e.target.value)}
                placeholder="Intervals API Key（任意）"
                style={{ padding: '10px 12px', borderRadius: 10, border: `1px solid ${t.border}`, background: t.inputBg, color: t.text }}
              />
            </div>

            <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={saveSettings}
                style={{
                  padding: '9px 18px',
                  borderRadius: 10,
                  border: 'none',
                  background: t.accent,
                  color: t.accentText,
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: 'pointer',
                }}
              >
                保存して反映
              </button>
            </div>
          </section>
        )}

        <form
          onSubmit={handleSubmit}
          style={{
            marginTop: 16,
            padding: 14,
            borderRadius: 16,
            border: `1px solid ${t.border}`,
            background: t.card,
            boxShadow: t.shadow,
          }}
        >
          <div style={{ display: 'flex', gap: 10 }}>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="練習メニュー、疲労感、レース調整などを相談..."
              style={{
                flex: 1,
                padding: '12px 14px',
                borderRadius: 12,
                border: `1px solid ${t.border}`,
                background: t.inputBg,
                color: t.text,
                fontSize: 14,
              }}
            />
            <button
              type="submit"
              disabled={loading}
              style={{
                padding: '0 20px',
                borderRadius: 12,
                border: 'none',
                background: t.accent,
                color: t.accentText,
                fontWeight: 700,
                fontSize: 14,
                cursor: 'pointer',
                opacity: loading ? 0.7 : 1,
              }}
            >
              {loading ? '分析中...' : '分析する'}
            </button>
          </div>

          <div style={{ marginTop: 10, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setShowNote((v) => !v)}
              style={{
                padding: '5px 10px',
                borderRadius: 8,
                border: `1px solid ${t.border}`,
                background: t.subBg,
                color: t.text,
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              {showNote ? 'メモを隠す' : 'メモ・ログ添付'}
            </button>
            <label style={{ fontSize: 12, color: t.muted, cursor: 'pointer' }}>
              ファイル読込（GPX/TCX/CSV/TXT）
              <input type="file" accept=".gpx,.tcx,.csv,.txt" onChange={handleFileAttach} style={{ display: 'none' }} />
            </label>
            {noteContext.trim() && (
              <button
                type="button"
                onClick={() => setNoteContext('')}
                style={{
                  fontSize: 12,
                  color: '#e11d48',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                メモをクリア
              </button>
            )}
          </div>

          {showNote && (
            <div style={{ marginTop: 10 }}>
              <textarea
                rows={4}
                value={noteContext}
                onChange={(e) => setNoteContext(e.target.value)}
                placeholder="脚の張り、睡眠、ログ抜粋など（任意）"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: 12,
                  borderRadius: 10,
                  border: `1px solid ${t.border}`,
                  background: t.inputBg,
                  color: t.text,
                  fontSize: 12,
                }}
              />
            </div>
          )}
        </form>

        <main style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {reports.map((rep) => (
            <article
              key={rep.id}
              style={{
                padding: 20,
                borderRadius: 16,
                border: `1px solid ${rep.isError ? t.errorBorder : t.border}`,
                background: rep.isError ? t.errorBg : t.card,
                boxShadow: t.shadow,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  paddingBottom: 10,
                  marginBottom: 12,
                  borderBottom: `1px solid ${rep.isError ? t.errorBorder : t.border}`,
                  fontSize: 12,
                }}
              >
                <div>
                  <strong style={{ color: rep.isError ? t.errorText : t.accent }}>{rep.title}</strong>
                  {rep.query && <span style={{ color: t.muted, marginLeft: 8 }}>「{rep.query}」</span>}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ color: t.muted }}>{rep.meta}</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(rep.id, rep.text)}
                    style={{
                      padding: '3px 8px',
                      borderRadius: 6,
                      border: `1px solid ${t.border}`,
                      background: t.subBg,
                      color: t.muted,
                      fontSize: 11,
                      cursor: 'pointer',
                    }}
                  >
                    {copiedId === rep.id ? 'コピー済' : 'コピー'}
                  </button>
                </div>
              </div>
              <div style={{ lineHeight: 1.75, fontSize: 14, color: rep.isError ? t.errorText : t.text }}>
                {renderFormattedText(rep.text, t)}
              </div>
            </article>
          ))}
        </main>
      </div>
    </div>
  );
}
