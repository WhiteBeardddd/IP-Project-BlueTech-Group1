import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import SiteFooter from "./components/site-footer";
import SiteHeader from "./components/site-header";
import CareersAssistant from "./components/careers-assistant";
import { AuthProvider } from "@/lib/auth";
import "./globals.css";
import "./job-board.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "BlueTech Careers", template: "%s | BlueTech Careers" },
  description: "Open roles at BlueTech. Apply online and follow your application from screening to offer.",
};

export const viewport: Viewport = {
  themeColor: "#f2f1ed",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body>
        <a className="skip-link" href="#main-content">Skip to content</a>
        <AuthProvider>
          <div className="site">
            <SiteHeader />
            <div className="site-main" id="main-content" tabIndex={-1}>{children}</div>
            <SiteFooter />
            <CareersAssistant />
          </div>
        </AuthProvider>
      </body>
    </html>
  );
}
