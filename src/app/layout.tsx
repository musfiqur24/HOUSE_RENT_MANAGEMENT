import type { Metadata } from "next";
import localFont from "next/font/local";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

// Latin UI font (Inter) with Noto Sans Bengali as the glyph fallback. Both are
// bundled locally so Bangla renders offline and in PDFs from the same files.
const inter = localFont({
  src: [
    { path: "../assets/fonts/inter-400.woff2", weight: "400", style: "normal" },
    { path: "../assets/fonts/inter-600.woff2", weight: "600", style: "normal" },
    { path: "../assets/fonts/inter-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-inter",
  display: "swap",
});

const notoBengali = localFont({
  src: [
    { path: "../assets/fonts/noto-sans-bengali-400.woff2", weight: "400", style: "normal" },
    { path: "../assets/fonts/noto-sans-bengali-600.woff2", weight: "600", style: "normal" },
    { path: "../assets/fonts/noto-sans-bengali-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-bengali",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Rent Manager", template: "%s · Rent Manager" },
  description: "Multi-tenant property, tenant, rent and payment management.",
  applicationName: "Rent Manager",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  const messages = await getMessages();
  return (
    <html
      lang={locale}
      data-scroll-behavior="smooth"
      className={`${inter.variable} ${notoBengali.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-app text-slate-900">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <ToastProvider>{children}</ToastProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
