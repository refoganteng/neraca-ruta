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
  title: "NERUTA | Neraca Rumah Tangga",
  description:
    "NERUTA (Neraca Rumah Tangga): pencatatan keuangan rumah tangga berbasis zero-freespace accounting dengan multi anggota.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "NERUTA",
  },
  icons: {
    icon: [
      { url: "/favicon.webp?v=2", type: "image/webp" },
      { url: "/icons/icon-192.png?v=2", type: "image/png" },
    ],
    shortcut: "/favicon.webp?v=2",
    apple: "/apple-touch-icon.png?v=2",
  },
};

export const viewport: Viewport = {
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
