import type { Metadata, Viewport } from "next";
import { DM_Sans, Manrope } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-dm-sans",
  display: "swap",
});

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-manrope",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://neruta.my.id"),
  applicationName: "NERUTA",
  title: {
    default: "NERUTA | Neraca Rumah Tangga",
    template: "%s | NERUTA",
  },
  description:
    "NERUTA (Neraca Rumah Tangga) adalah aplikasi pencatatan arus kas, tabungan, budget, dan neraca keuangan rumah tangga berbasis zero-freespace accounting dengan enkripsi privasi E2EE.",
  keywords: [
    "NERUTA",
    "Neraca Rumah Tangga",
    "aplikasi keuangan rumah tangga",
    "catatan keuangan rumah tangga",
    "budget rumah tangga",
    "zero-freespace accounting",
    "tabungan rumah tangga",
    "laporan keuangan rumah tangga",
  ],
  authors: [{ name: "Revo Nando", url: "https://revonando.my.id" }],
  creator: "Revo Nando",
  publisher: "NERUTA",
  alternates: {
    canonical: "https://neruta.my.id/login",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "id_ID",
    url: "https://neruta.my.id",
    siteName: "NERUTA",
    title: "NERUTA | Neraca Rumah Tangga",
    description:
      "Catat arus kas rumah tangga dengan prinsip neraca seimbang. Pisahkan Freespace siap belanja dari tabungan berjangka, pantau saldo nyata tiap rekening dan alokasi.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "NERUTA - Neraca Rumah Tangga",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "NERUTA | Neraca Rumah Tangga",
    description:
      "Aplikasi pencatatan arus kas, tabungan, dan neraca keuangan rumah tangga dengan prinsip zero-freespace accounting.",
    images: ["/og-image.png"],
  },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "NERUTA",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon.webp", type: "image/webp" },
    ],
    shortcut: "/favicon.ico",
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F5EFE4" },
    { media: "(prefers-color-scheme: dark)", color: "#0E110E" },
  ],
};

const themeInitScript = `
(function(){
  try {
    var t = localStorage.getItem('neraca-theme');
    if (t === 'dark' || (!t && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
      document.documentElement.classList.add('dark');
    }
    var p = localStorage.getItem('neruta-privacy-mode');
    if (p !== '0') {
      document.documentElement.classList.add('privacy-hidden');
    }
  } catch (e) {}
})();
`;

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": "https://neruta.my.id/#website",
      name: "NERUTA",
      alternateName: ["Neraca Rumah Tangga", "NERUTA App"],
      url: "https://neruta.my.id",
      inLanguage: "id-ID",
    },
    {
      "@type": "Organization",
      "@id": "https://neruta.my.id/#organization",
      name: "NERUTA",
      url: "https://neruta.my.id",
      logo: {
        "@type": "ImageObject",
        url: "https://neruta.my.id/icons/icon-512.png",
        width: 512,
        height: 512,
      },
      sameAs: [
        "https://revonando.my.id",
        "https://www.instagram.com/refonnddd",
      ],
    },
    {
      "@type": "SoftwareApplication",
      name: "NERUTA - Neraca Rumah Tangga",
      applicationCategory: "FinanceApplication",
      operatingSystem: "Web, Android, iOS",
      url: "https://neruta.my.id",
      image: "https://neruta.my.id/og-image.png",
      description:
        "Aplikasi pencatatan arus kas, tabungan, budget, dan neraca keuangan rumah tangga berbasis zero-freespace accounting dengan enkripsi privasi E2EE.",
      author: {
        "@type": "Person",
        name: "Revo Nando",
        url: "https://revonando.my.id",
      },
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "IDR",
      },
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${dmSans.variable} ${manrope.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] antialiased"
      >
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
