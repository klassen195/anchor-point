import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AppHeader, AppHeaderFallback } from "@/components/AppHeader";
import { ShiftScheduleGate } from "@/components/ShiftScheduleGate";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Anchor Point",
  description: "Fire department training LMS and shift exchange",
};

async function isKioskRequest() {
  const pathname = (await headers()).get("x-pathname") ?? "";
  return (
    pathname.startsWith("/signage/view/") ||
    pathname.startsWith("/s/") ||
    pathname.startsWith("/station-supplies/kiosk/") ||
    pathname.startsWith("/callouts/respond/")
  );
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const kiosk = await isKioskRequest();

  return (
    <html lang="en-US" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="flex min-h-full flex-col font-sans" suppressHydrationWarning>
        {kiosk ? null : (
          <Suspense fallback={<AppHeaderFallback />}>
            <AppHeader />
          </Suspense>
        )}
        <Suspense
          fallback={
            <main className={kiosk ? "min-h-full flex-1" : "min-h-[calc(100vh-5rem)] flex-1"} aria-busy="true" />
          }
        >
          {kiosk ? (
            <main className="min-h-full flex-1">{children}</main>
          ) : (
            <ShiftScheduleGate>
              <main className="min-h-[calc(100vh-5rem)] flex-1">{children}</main>
            </ShiftScheduleGate>
          )}
        </Suspense>
        {kiosk ? null : (
          <footer className="mt-auto border-t bg-muted/50 py-8">
            <div className="container mx-auto px-4 text-center text-sm text-muted-foreground">
              <p>© {new Date().getFullYear()} Anchor Point</p>
            </div>
          </footer>
        )}
      </body>
    </html>
  );
}
