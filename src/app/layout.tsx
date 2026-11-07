import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/ui";

export const metadata: Metadata = {
  title: "Secret Mission",
  description: "A party game of secret missions, quiet sabotage and wild accusations. Join with a code, play on your phone.",
  applicationName: "Secret Mission",
  appleWebApp: { capable: true, title: "Secret Mission", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#070b1a",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
