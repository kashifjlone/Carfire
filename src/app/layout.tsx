import type { Metadata } from "next";
import "./globals.css";
import { PwaRegistrar } from "@/components/pwa/PwaRegistrar";

export const metadata: Metadata = {
  title: "Australian Used-Car Dealership SaaS",
  description: "B2B multi-tenant SaaS platform for independent Australian used-car dealerships",
  manifest: "/manifest.webmanifest",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-AU">
      <body className="antialiased min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        {children}
        <PwaRegistrar />
      </body>
    </html>
  );
}
