'use client';

import { useEffect, useState } from 'react';

const GAS_URL = process.env.NEXT_PUBLIC_GAS_URL || '';

export default function Home() {
  const [apiKey, setApiKey] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'こんにちは。右上の「APIキー」からご自身のGemini APIキーを設定すると、トレーニング・ケア・レース計画の相談ができます。',
    },
  ]);

  useEffect(() => {
    const saved = localStorage.getItem('team100mile_gemini_key') || '';
    setApiKey(saved);
    if (!saved) setShowSettings(true);
  }, []);

  const saveApiKey = () => {
    localStorage.setItem('team100mile_gemini_key', apiKey.trim());
    setShowSettings(false);
  };

  const sendMessage = async (e) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || loading) return;

    if (!apiKey.trim()) {
      setShowSettings(true);
      return;
    }
    if (!GAS_URL) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: 'Vercelの環境変数 NEXT_PUBLIC_GAS_URL が未設定です。' },
      ]);
      return;
    }

    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch(GAS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          message: trimmed,
          apiKey: apiKey.trim(),
        }),
      });
      const data = await res.json();
      const replyText = data.error ? `エラー: ${data.error}` : data.reply || '応答が空でした。';
      setMessages((prev) => [...prev, { role: 'assistant', text: replyText }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: `通信エラーが発生しました: ${err.message}` },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: 720, margin: '0 auto', minHeight: '100vh', display: 'flex', flexDirection: 'column', padding: 16 }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 12, borderBottom: '1px solid #334155' }}>
        <strong>Team100mile AI</strong>
        <button
          onClick={() => setShowSettings((v) => !v)}
          style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid #475569', background: '#1e293b', color: '#f8fafc', cursor: 'pointer' }}
        >
          APIキー設定
        </button>
      </header>

      {showSettings && (
        <section style={{ marginTop: 12, padding: 12, borderRadius: 10, background: '#1e293b', border: '1px solid #334155' }}>
          <div style={{ fontSize: 13, marginBottom: 8 }}>
            ご自身のGemini APIキーを入力してください（この端末のブラウザにのみ保存されます）。
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="AIza..."
              style={{ flex: 1, padding: 8, borderRadius: 8, border: '1px solid #475569', background: '#0f172a', color: '#f8fafc' }}
            />
            <button
              onClick={saveApiKey}
              style={{ padding: '8px 14px', borderRadius: 8, border: 'none', background: '#2563eb', color: '#fff', cursor: 'pointer' }}
            >
              保存
            </button>
          </div>
        </section>
      )}

      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10, padding: '16px 0', overflowY: 'auto' }}>
        {messages.map((m, idx) => (
          <div
            key={idx}
            style={{
              alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
              maxWidth: '85%',
              padding: '10px 14px',
              borderRadius: 12,
              background: m.role === 'user' ? '#2563eb' : '#1e293b',
              whiteSpace: 'pre-wrap',
              lineHeight: 1.6,
              fontSize: 14,
            }}
          >
            {m.text}
          </div>
        ))}
        {loading && <div style={{ color: '#94a3b8', fontSize: 13 }}>回答を作成中...</div>}
      </main>

      <form onSubmit={sendMessage} style={{ display: 'flex', gap: 8, paddingTop: 8, borderTop: '1px solid #334155' }}>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="練習メニュー、補給、ケアなどを相談..."
          style={{ flex: 1, padding: 12, borderRadius: 10, border: '1px solid #475569', background: '#1e293b', color: '#f8fafc' }}
        />
        <button
          type="submit"
          disabled={loading}
          style={{ padding: '0 18px', borderRadius: 10, border: 'none', background: '#16a34a', color: '#fff', cursor: 'pointer' }}
        >
          送信
        </button>
      </form>
    </div>
  );
}
