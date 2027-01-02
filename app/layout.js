import './globals.css';

export const metadata = {
  title: 'Team100mile AI',
  description: 'チーム専用トレーニング・レース相談PWA',
  manifest: '/manifest.json',
  icons: {
    icon: '/apple-touch-icon.png',
    apple: '/apple-touch-icon.png',
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
