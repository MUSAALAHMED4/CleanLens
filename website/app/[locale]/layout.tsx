import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Alexandria, IBM_Plex_Sans_Arabic, IBM_Plex_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { languages, dirFor } from "../i18n/settings";
import { getTranslation } from "../i18n";
import { THEME_KEY } from "@/lib/constants";

const alexandria = Alexandria({
  variable: "--font-alexandria",
  subsets: ["arabic", "latin", "latin-ext"],
  weight: ["400", "600", "800"],
});

const plexArabic = IBM_Plex_Sans_Arabic({
  variable: "--font-plex-arabic",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600"],
});

const plex = IBM_Plex_Sans({
  variable: "--font-plex",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
});

const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  weight: ["400", "600"],
});

type LayoutProps = Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}>;

export function generateStaticParams() {
  return languages.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps): Promise<Metadata> {
  const { locale } = await params;
  const { t } = await getTranslation(locale);
  return {
    title: t("meta.title"),
    description: t("meta.description"),
    alternates: {
      languages: Object.fromEntries(languages.map((l) => [l, `/${l}`])),
    },
  };
}

export default async function RootLayout({ children, params }: LayoutProps) {
  const { locale } = await params;
  if (!languages.includes(locale)) notFound();

  return (
    <html
      lang={locale}
      dir={dirFor(locale)}
      data-theme="light"
      className={`${alexandria.variable} ${plexArabic.variable} ${plex.variable} ${jetbrains.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Restore a saved dark choice before first paint; light is the default. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("${THEME_KEY}")==="dark")document.documentElement.dataset.theme="dark"}catch(e){}`,
          }}
        />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
