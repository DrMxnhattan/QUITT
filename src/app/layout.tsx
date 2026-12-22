import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { KEEP_OFFER } from "@/lib/install";
import { readTheme } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "QUITT", template: "%s, QUITT" },
  description: "Divide gastos y queda en cero con los demás.",
  appleWebApp: { title: "QUITT", statusBarStyle: "default" },
};

const LIGHT = "#f2f2f7";
const DARK = "#000000";

/** The color around the page, which the installed application shows in its bar. */
export async function generateViewport(): Promise<Viewport> {
  const theme = readTheme((await cookies()).get("tema")?.value);
  const themeColor = theme === "light" ? LIGHT : theme === "dark" ? DARK
    : [{ media: "(prefers-color-scheme: light)", color: LIGHT }, { media: "(prefers-color-scheme: dark)", color: DARK }];
  return { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = readTheme((await cookies()).get("tema")?.value);
  return (
    <html lang="es-CO" data-theme={theme}>
      <head><script dangerouslySetInnerHTML={{ __html: KEEP_OFFER }} /></head>
      <body>{children}</body>
    </html>
  );
}
