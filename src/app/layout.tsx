import type { Metadata } from "next";
import { Geist_Mono, Lexend } from "next/font/google";
import { SafeAnalytics } from "@/components/analytics/SafeAnalytics";
import { AppShell } from "@/components/layout/AppShell";
import { isAuthEmailFlowsEnabled } from "@/lib/auth/policy";
import { getCurrentUser, isContentAdminUser } from "@/lib/auth/session";
import { hasCompletedDiagnostic } from "@/lib/diagnostic";
import { pilotLearnerAllowed } from "@/lib/diagnostic-v2/feature";
import { initializeThemeScript } from "@/lib/theme-preference";
import { isIndexableDeployment } from "@/lib/site-indexing";
import "./globals.css";

const lexend = Lexend({
  variable: "--font-lexend",
  subsets: ["latin", "latin-ext", "vietnamese"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

function getMetadataBase() {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!appUrl) return undefined;

  try {
    return new URL(appUrl);
  } catch {
    return undefined;
  }
}

export const metadata: Metadata = {
  ...(!isIndexableDeployment() ? { robots: { index: false, follow: false } } : {}),
  metadataBase: getMetadataBase(),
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
  const diagnosticCompleted = user ? await hasCompletedDiagnostic(user.id) : false;
  const canAdmin = isContentAdminUser(user);
  const showUnverifiedEmailReminder = Boolean(user && user.emailVerifiedAt === null && !canAdmin && isAuthEmailFlowsEnabled());

  return (
    <html
      lang="vi"
      suppressHydrationWarning
      className={`${lexend.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head><script dangerouslySetInnerHTML={{ __html: initializeThemeScript }} /></head>
      <body className="min-h-full">
        <AppShell
          user={user ? { displayName: user.displayName, role: user.role } : null}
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
