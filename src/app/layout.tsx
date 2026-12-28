import type { Metadata } from "next";
import { Geist_Mono, Lexend } from "next/font/google";
import localFont from "next/font/local";
import { SafeAnalytics } from "@/components/analytics/SafeAnalytics";
import { AppShell } from "@/components/layout/AppShell";
import { examPreferenceBootstrap } from "@/components/exam/exam-preferences";
import { isAuthEmailFlowsEnabled } from "@/lib/auth/policy";
import { getCurrentUser, isContentAdminUser } from "@/lib/auth/session";
import { hasCompletedDiagnostic } from "@/lib/diagnostic";
import { pilotLearnerAllowed } from "@/lib/diagnostic-v2/feature";
import { initializeThemeScript } from "@/lib/theme-preference";
import { privateRobots, siteOrigin } from "@/lib/site-indexing";
import { getUserVocabularySummary } from "@/lib/vocabulary/progress-service";
import "./globals.css";

const lexend = Lexend({
  variable: "--font-lexend",
  subsets: ["latin", "latin-ext", "vietnamese"],
  display: "optional",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const editorialSerif = localFont({
  src: "./fonts/englishphile-serif.woff2",
  variable: "--font-editorial",
  weight: "400 700",
  display: "optional",
  adjustFontFallback: "Times New Roman",
  fallback: ["Times New Roman", "serif"],
});

export const metadata: Metadata = {
  robots: privateRobots,
  metadataBase: new URL(siteOrigin),
  title: {
    default: "Englishphile",
    template: "%s | Englishphile",
  },
  description: "Nền tảng luyện chuyên Anh theo trình độ, phát hiện điểm yếu và gợi ý bài luyện phù hợp.",
  openGraph: {
    title: "Englishphile",
    description: "Diagnostic, Gym luyện tập, Contests và Wiki cho học sinh ôn chuyên Anh.",
    siteName: "Englishphile",
    locale: "vi_VN",
    type: "website",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getCurrentUser();
  const [diagnosticCompleted, vocabularySummary] = user ? await Promise.all([
    hasCompletedDiagnostic(user.id),
    getUserVocabularySummary(user.id).catch(() => null),
  ]) : [false, null];
  const canAdmin = isContentAdminUser(user);
  const showUnverifiedEmailReminder = Boolean(user && user.emailVerifiedAt === null && !canAdmin && isAuthEmailFlowsEnabled());

  return (
    <html
      lang="vi"
      suppressHydrationWarning
      className={`${lexend.variable} ${geistMono.variable} ${editorialSerif.variable} h-full antialiased`}
    >
      <head><script dangerouslySetInnerHTML={{ __html: initializeThemeScript + examPreferenceBootstrap }} /></head>
      <body className="min-h-full">
        <AppShell
          user={user ? { id: user.id, displayName: user.displayName, role: user.role } : null}
          vocabularyDueCount={vocabularySummary?.dueCount ?? 0}
          canAdmin={canAdmin}
          showUnverifiedEmailReminder={showUnverifiedEmailReminder}
          showDiagnosticLink={!diagnosticCompleted || Boolean(user && pilotLearnerAllowed(user.id))}
        >
          {children}
        </AppShell>
        <SafeAnalytics />
      </body>
    </html>
  );
}
