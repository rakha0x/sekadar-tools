import type { Metadata } from "next";
import { DM_Sans, Aleo, JetBrains_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { PWARegister } from "@/components/pwa-register";
import { Navbar } from "@/components/navbar";
import "./globals.css";

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

const aleo = Aleo({
  variable: "--font-aleo",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "SekadarTools — Developer Tools Collection",
    template: "%s | SekadarTools",
  },
  description:
    "A curated collection of free, fast, and privacy-friendly developer utilities. Encode, decode, format, and transform data right in your browser.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "SekadarTools",
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${dmSans.variable} ${aleo.variable} ${jetbrainsMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <meta name="theme-color" content="#c5030c" />
        <link rel="apple-touch-icon" href="/icons/icon-192x192.png" />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <ThemeProvider>
          <PWARegister />
          <Navbar />
          <main className="flex-1">{children}</main>
          <footer className="border-t border-border/50 py-6">
            <div className="mx-auto max-w-5xl px-4 sm:px-6">
              <p className="text-center text-xs font-medium text-foreground/70">
                Privacy-first · Runs offline · MIT
              </p>
              <p className="mt-1 text-center text-xs text-muted-foreground">
                Tools run in your browser. Optional network features (such as
                Markdown sharing) are opt-in.
              </p>
            </div>
          </footer>
        </ThemeProvider>
      </body>
    </html>
  );
}
