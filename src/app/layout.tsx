import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { readTheme } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Parejo", template: "%s, Parejo" },
  description: "Divide gastos y queda en cero con los demás.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = readTheme((await cookies()).get("tema")?.value);
  return (
    <html lang="es-CO" data-theme={theme}>
      <body>{children}</body>
    </html>
  );
}
