import type { Metadata, Viewport } from 'next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Random Radio — Infinite Continuous Online Music Player',
  description:
    'A modern personal online music radio station that continuously plays randomized songs with cycle-exhausted shuffling, zero repeats, and high quality audio.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Random Radio',
  },
  applicationName: 'Random Radio',
  keywords: [
    'random music player',
    'online radio',
    'continuous music',
    'lofi radio',
    'synthwave radio',
    'shuffle player',
    'ambient music',
  ],
  authors: [{ name: 'Random Radio Team' }],
  icons: {
    icon: '/favicon.ico',
    apple: '/icon-192.png',
  },
};

export const viewport: Viewport = {
  themeColor: '#0a0a0a',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>📻</text></svg>" />
      </head>
      <body className="bg-neutral-950 text-neutral-100 antialiased min-h-screen">
        {children}
        <SpeedInsights />
      </body>
    </html>
  );
}
