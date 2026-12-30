'use client';

import { useEffect, useState } from 'react';

const GAS_URL = process.env.NEXT_PUBLIC_GAS_URL || '';

const STORAGE_KEYS = {
  geminiKey: 'team100mile_gemini_key',
  intervalsAthleteId: 'team100mile_intervals_athlete_id',
  intervalsApiKey: 'team100mile_intervals_api_key',
};

export default function Home() {
  const [apiKey, setApiKey] = useState('');
  const [intervalsAthleteId, setIntervalsAthleteId] = useState('');
  const [intervalsApiKey, setIntervalsApiKey] = useState('');

  const [showSettings, setShowSettings] = useState(false);
  const [showNote, setShowNote] = useState(false);
  const [input, setInput] = useState('');
  const [noteContext, setNoteContext] = useState('');
  const [loading, setLoading] = useState(false);
  const [reports, setReports] = useState([
    {
      id: 'welcome',
      title: 'Briefing',
      meta: 'Ready',
      query: '',
      text: '右上の「連携・API設定」からGemini APIキーを設定してください。Intervals.icuのIDとAPIキーを入れると、あなたのコンディションを反映したブリーフィングを出します。',
      isError: false,
    },
  ]);

  useEffect(() => {
    const savedGemini = localStorage.getItem(STORAGE_KEYS.geminiKey) || '';
    const savedAthleteId = localStorage.getItem(STORAGE_KEYS.intervalsAthleteId) || '';
    const savedIntervalsKey = localStorage.getItem(STORAGE_KEYS.intervalsApiKey) || '';

    setApiKey(savedGemini);
    setIntervalsAthleteId(savedAthleteId);
    setIntervalsApiKey(savedIntervalsKey);

    if (!savedGemini) setShowSettings(true);
  }, []);

  const isIntervalsLinked = Boolean(intervalsAthleteId.trim() && intervalsApiKey.trim());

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
        background: '#070b14',
        color: '#e2e8f0',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        padding: '24px 16px',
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
            border: '1px solid #1e293b',
            background: '#0f172a',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                background: 'linear-gradient(135deg, #34d399, #22d3ee)',
                color: '#020617',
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
                <span style={{ fontWeight: 700, fontSize: 16, color: '#f8fafc' }}>Team100mile</span>
                <span
                  style={{
                    fontSize: 11,
                    padding: '2px 10px',
                    borderRadius: 999,
                    background: isIntervalsLinked ? 'rgba(16,185,129,0.15)' : '#1e293b',
                    color: isIntervalsLinked ? '#6ee7b7' : '#94a3b8',
                    border: `1px solid ${isIntervalsLinked ? 'rgba(16,185,129,0.4)' : '#334155'}`,
                  }}
                >
                  {isIntervalsLinked ? `Intervals: ${intervalsAthleteId.trim()}` : 'Intervals: 未連携'}
                </span>
              </div>
              <div style={{ fontSize: 12, color: '#94a3b8' }}>Team Know-How & Individual Telemetry</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            style={{
              padding: '8px 14px',
              borderRadius: 10,
              border: '1px solid #334155',
              background: '#1e293b',
              color: '#f8fafc',
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            {showSettings ? '閉じる' : '連携・API設定'}
          </button>
        </header>

        {showSettings && (
          <section
            style={{
              marginTop: 12,
              padding: 18,
              borderRadius: 16,
              border: '1px solid #1e293b',
              background: '#0f172a',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <div style={{ fontSize: 13, color: '#cbd5e1' }}>
                認証情報はブラウザの localStorage にのみ保存されます。
              </div>
              <button
                type="button"
                onClick={clearIntervalsSettings}
                style={{
                  padding: '6px 10px',
                  borderRadius: 8,
                  border: '1px solid rgba(244,63,94,0.4)',
                  background: 'rgba(244,63,94,0.12)',
                  color: '#fda4af',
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
                style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid #334155', background: '#020617', color: '#fff' }}
              />
              <input
                type="text"
                value={intervalsAthleteId}
                onChange={(e) => setIntervalsAthleteId(e.target.value)}
                placeholder="Intervals Athlete ID（例: i568972）"
                style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid #334155', background: '#020617', color: '#fff' }}
              />
              <input
                type="password"
                value={intervalsApiKey}
                onChange={(e) => setIntervalsApiKey(e.target.value)}
                placeholder="Intervals API Key（任意）"
                style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid #334155', background: '#020617', color: '#fff' }}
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
                  background: '#34d399',
                  color: '#020617',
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
            border: '1px solid #1e293b',
            background: '#0f172a',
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
                border: '1px solid #334155',
                background: '#020617',
                color: '#fff',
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
                background: '#22d3ee',
                color: '#020617',
                fontWeight: 700,
                fontSize: 14,
                cursor: 'pointer',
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
                border: '1px solid #334155',
                background: '#020617',
                color: '#cbd5e1',
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              {showNote ? 'メモを隠す' : 'メモ・ログ添付'}
            </button>
            <label style={{ fontSize: 12, color: '#94a3b8', cursor: 'pointer' }}>
              ファイル読込（GPX/TCX/CSV/TXT）
              <input type="file" accept=".gpx,.tcx,.csv,.txt" onChange={handleFileAttach} style={{ display: 'none' }} />
            </label>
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
                  border: '1px solid #334155',
                  background: '#020617',
                  color: '#e2e8f0',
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
                border: `1px solid ${rep.isError ? 'rgba(244,63,94,0.45)' : '#1e293b'}`,
                background: rep.isError ? 'rgba(69,10,10,0.35)' : '#0f172a',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 8,
                  paddingBottom: 10,
                  marginBottom: 12,
                  borderBottom: '1px solid #1e293b',
                  fontSize: 12,
                }}
              >
                <div>
                  <strong style={{ color: '#34d399' }}>{rep.title}</strong>
                  {rep.query && <span style={{ color: '#94a3b8', marginLeft: 8 }}>「{rep.query}」</span>}
                </div>
                <span style={{ color: '#64748b' }}>{rep.meta}</span>
              </div>
              <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.75, fontSize: 14, color: '#e2e8f0' }}>
                {rep.text}
              </div>
            </article>
          ))}
        </main>
      </div>
    </div>
  );
}
