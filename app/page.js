'use client';

import { useEffect, useState } from 'react';

const GAS_URL = process.env.NEXT_PUBLIC_GAS_URL || '';

const STORAGE_KEYS = {
  geminiKey: 'team100mile_gemini_key',
  intervalsAthleteId: 'team100mile_intervals_athlete_id',
  intervalsApiKey: 'team100mile_intervals_api_key',
};

const PRESETS = [
  {
    label: '今日の練習メニュー',
    desc: 'CTL/ATL/TSBと直近ログから提案',
    prompt: '直近のコンディション（CTL/ATL/TSB/HRV）と練習ログを踏まえ、今日取り組むべき練習メニューと強度目安を提案してください。',
  },
  {
    label: '疲労・回復チェック',
    desc: 'オーバートレーニング兆候を確認',
    prompt: '現在のCTL/ATL/TSBやHRV・安静時心拍のバランスから、疲労の蓄積度と休養・リカバリーの優先度を評価してください。',
  },
  {
    label: '直近ログの振り返り',
    desc: '負荷配分と改善ポイントを整理',
    prompt: '直近のアクティビティ履歴を振り返り、良かった点と次のセッションで意識すべきポイントを簡潔にまとめてください。',
  },
  {
    label: 'レース・テーパリング',
    desc: '調整期の動きと補給方針',
    prompt: 'ロング・ウルトラトレイルに向けて、現在のフィットネスを維持しつつ疲労を抜くための調整方針を教えてください。',
  },
];

export default function Home() {
  const [apiKey, setApiKey] = useState('');
  const [intervalsAthleteId, setIntervalsAthleteId] = useState('');
  const [intervalsApiKey, setIntervalsApiKey] = useState('');

  const [showSettings, setShowSettings] = useState(false);
  const [input, setInput] = useState('');
  const [noteContext, setNoteContext] = useState('');
  const [loading, setLoading] = useState(false);
  const [reports, setReports] = useState([
    {
      id: 'welcome',
      title: 'Coach Briefing',
      meta: 'Ready',
      query: '',
      text: '右上の「連携・API設定」からGemini APIキーを設定してください。Intervals.icuのAthlete IDとAPIキーを入れると、あなた個人のコンディションを反映したブリーフィングを作成します。',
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

    if (!savedGemini) {
      setShowSettings(true);
    }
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
        [prev.trim(), `[添付: ${file.name}]\n${snippet}`].filter(Boolean).join('\n\n')
      );
    } else {
      setNoteContext((prev) =>
        [prev.trim(), `[添付ファイル名: ${file.name}（要約メモを手入力してください）]`].filter(Boolean).join('\n\n')
      );
    }
    e.target.value = '';
  };

  const runAnalysis = async (rawPrompt) => {
    const trimmed = (rawPrompt || '').trim();
    if (!trimmed || loading) return;

    if (!apiKey.trim()) {
      setShowSettings(true);
      return;
    }
    if (!GAS_URL) {
      setReports((prev) => [
        {
          id: String(Date.now()),
          title: 'Configuration Error',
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
          title: isIntervalsLinked ? 'Personal Telemetry Briefing' : 'Team Knowledge Briefing',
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
          text: `通信エラーが発生しました: ${err.message}`,
          isError: true,
        },
        ...prev,
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    runAnalysis(input);
  };

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 selection:bg-emerald-500/30">
      <div className="mx-auto max-w-6xl px-4 py-6">
        {/* Top Cockpit Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800/90 bg-slate-900/70 px-5 py-4 backdrop-blur">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 font-bold text-slate-950">
              100M
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold tracking-tight text-white">Team100mile Cockpit</h1>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                    isIntervalsLinked
                      ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40'
                      : 'bg-slate-800 text-slate-400 ring-1 ring-slate-700'
                  }`}
                >
                  {isIntervalsLinked ? `Intervals: ${intervalsAthleteId.trim()}` : 'Intervals: 未連携'}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Endurance AI Briefing · Team Know-How & Individual Telemetry
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            className="rounded-xl border border-slate-700 bg-slate-800/90 px-4 py-2 text-xs font-medium text-slate-100 transition hover:border-slate-500 hover:bg-slate-800"
          >
            {showSettings ? '設定を閉じる' : '連携・API設定'}
          </button>
        </header>

        {/* Collapsible Auth Drawer */}
        {showSettings && (
          <section className="mt-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-white">認証・個別連携設定</h2>
                <p className="text-xs text-slate-400">
                  サーバーには保存されず、このブラウザの localStorage にのみ保持されます。
                </p>
              </div>
              <button
                type="button"
                onClick={clearIntervalsSettings}
                className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-200 hover:bg-rose-500/20"
              >
                Intervals連携をクリア
              </button>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Gemini API Key（必須）
                </label>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="AIza..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Intervals.icu Athlete ID（任意）
                </label>
                <input
                  type="text"
                  value={intervalsAthleteId}
                  onChange={(e) => setIntervalsAthleteId(e.target.value)}
                  placeholder="例: i568972"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-400"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Intervals.icu API Key（任意）
                </label>
                <input
                  type="password"
                  value={intervalsApiKey}
                  onChange={(e) => setIntervalsApiKey(e.target.value)}
                  placeholder="個人のAPIキー"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-400"
                />
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={saveSettings}
                className="rounded-xl bg-emerald-500 px-5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
              >
                保存して反映
              </button>
            </div>
          </section>
        )}

        {/* Main 2-Column Cockpit */}
        <div className="mt-6 grid gap-6 lg:grid-cols-[340px_1fr]">
          {/* Left: Controls & Presets */}
          <aside className="space-y-4">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Quick Briefings
                </h2>
                <span className="text-[11px] text-slate-500">1-Click</span>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
                {PRESETS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    disabled={loading}
                    onClick={() => runAnalysis(item.prompt)}
                    className="group rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-left transition hover:border-emerald-500/50 hover:bg-slate-900 disabled:opacity-50"
                  >
                    <div className="text-sm font-medium text-white group-hover:text-emerald-300">
                      {item.label}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">{item.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Session Note / Log Draft
                </h2>
                <label className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-700">
                  ファイル読込
                  <input
                    type="file"
                    accept=".gpx,.tcx,.csv,.txt"
                    onChange={handleFileAttach}
                    className="hidden"
                  />
                </label>
              </div>
              <textarea
                rows={4}
                value={noteContext}
                onChange={(e) => setNoteContext(e.target.value)}
                placeholder="脚の張り、睡眠感、GPX/TCX/CSVの抜粋など（任意）"
                className="w-full rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs text-slate-200 outline-none focus:border-cyan-500"
              />
              {noteContext && (
                <button
                  type="button"
                  onClick={() => setNoteContext('')}
                  className="mt-2 text-[11px] text-slate-400 hover:text-slate-200"
                >
                  メモをクリア
                </button>
              )}
            </div>
          </aside>

          {/* Right: Briefing Feed + Compact Query Bar */}
          <main className="flex min-h-[580px] flex-col rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
            <form onSubmit={handleSubmit} className="mb-5 flex gap-2.5">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="例: 週末の30km走のペース配分と補給計画を相談したい"
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white outline-none focus:border-emerald-400"
              />
              <button
                type="submit"
                disabled={loading}
                className="rounded-xl bg-cyan-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:opacity-50"
              >
                {loading ? '分析中...' : '分析する'}
              </button>
            </form>

            {loading && (
              <div className="mb-4 flex items-center gap-3 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 text-xs text-cyan-200">
                <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-300" />
                チームナレッジとテレメトリを照合してブリーフィングを生成中...
              </div>
            )}

            <div className="flex-1 space-y-4 overflow-y-auto">
              {reports.map((rep) => (
                <article
                  key={rep.id}
                  className={`rounded-2xl border p-5 ${
                    rep.isError
                      ? 'border-rose-500/40 bg-rose-950/20'
                      : 'border-slate-800 bg-slate-950/80'
                  }`}
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                        {rep.title}
                      </span>
                      {rep.query && (
                        <span className="text-xs text-slate-400">· 「{rep.query}」</span>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-slate-500">{rep.meta}</span>
                  </div>
                  <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-200">
                    {rep.text}
                  </div>
                </article>
              ))}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
