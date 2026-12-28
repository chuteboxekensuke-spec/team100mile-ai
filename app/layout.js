import './globals.css';

export const metadata = {
  title: 'Team100mile AI',
  description: 'チーム専用トレーニング・レース相談PWA',
  manifest: '/manifest.json',
};

export default function RootLayout({ children }) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
