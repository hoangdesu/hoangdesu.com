import type { Metadata, Viewport } from 'next';
import { Be_Vietnam_Pro, Poppins } from 'next/font/google';

import './globals.css';
import Script from 'next/script';

export const metadata: Metadata = {
  metadataBase: new URL('https://hoangdesu.com'),
  title: 'Brian Nguyen',
  description: 'A Software Engineer from Vietnam 🇻🇳',
};

export const viewport: Viewport = {
  themeColor: '#050505',
};

// Poppins has no Vietnamese subset, so letters like ớ and ệ fall through to
// Be Vietnam Pro instead of whatever system font happens to be around.
// No metric-adjusted fallback for Poppins, or that would catch them first.
const poppins = Poppins({
  weight: ['400', '700'],
  // only decides what is preloaded: the latin-ext faces still load on demand
  subsets: ['latin'],
  variable: '--font-poppins',
  adjustFontFallback: false,
});
const beVietnam = Be_Vietnam_Pro({
  weight: ['400', '700'],
  subsets: ['vietnamese'],
  variable: '--font-vietnamese',
  preload: false,
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang='en' className={`${poppins.variable} ${beVietnam.variable}`}>
      <head>
        <Script
          src={`https://www.googletagmanager.com/gtag/js?id=G-TVLDPK85RM`}
          strategy='afterInteractive'
        />
        <Script id='google-analytics' strategy='afterInteractive'>
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){ dataLayer.push(arguments); }
            gtag('js', new Date());
            gtag('config', 'G-TVLDPK85RM', {
              page_path: window.location.pathname,
            });
          `}
        </Script>
      </head>

      <body className='antialiased'>{children}</body>
    </html>
  );
}
