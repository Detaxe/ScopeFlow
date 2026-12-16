import type { Metadata } from "next";
import { IBM_Plex_Sans, Source_Serif_4 } from "next/font/google";
import { siteUrl } from "@/lib/config";
import "./globals.css";

const sans = IBM_Plex_Sans({
  subsets: ["cyrillic", "latin"],
  weight: ["400", "500", "600"],
  variable: "--font-sans",
  display: "swap",
});

const serif = Source_Serif_4({
  subsets: ["cyrillic", "latin"],
  weight: ["500", "600"],
  variable: "--font-serif",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: "ScopeFlow — допзапросы и маржа фиксированных проектов",
    template: "%s — ScopeFlow",
  },
  description:
    "Для веб-студий и разработчиков на фиксированной стоимости: исходный объём, цена и срок дополнительной работы, ответ клиента и маржа проекта.",
  openGraph: {
    title: "ScopeFlow — допзапросы и маржа фиксированных проектов",
    description:
      "Исходный объём фиксируется. Дополнительная работа получает цену, срок и ответ клиента до того, как её начинают.",
    locale: "ru_RU",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={`${sans.variable} ${serif.variable}`}>
      <body>{children}</body>
    </html>
  );
}
