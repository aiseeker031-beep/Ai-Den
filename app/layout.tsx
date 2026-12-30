import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, DM_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'AGENT HQ — 3D Interactive AI Workforce',
  description:
    'Interactive 3D AI Agent Workforce Dashboard and multi-agent task orchestration platform powered by Coarena AI.',
  openGraph: {
    title: 'AGENT HQ — 3D Interactive AI Workforce',
    description:
      'Manage a 3D team of specialized AI agents planning, executing, collaborating, and handing off real workspace artifacts.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'AGENT HQ — 3D Interactive AI Workforce',
    description:
      'Manage a 3D team of specialized AI agents planning, executing, collaborating, and handing off real workspace artifacts.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable} dark`}
    >
      <body
        suppressHydrationWarning
        className="bg-[#0d1015] text-[#f1f5f9] font-sans antialiased selection:bg-emerald-500/30 selection:text-emerald-200 overflow-x-hidden"
      >
        {children}
      </body>
    </html>
  );
}
