"use client"
import "./globals.css";
import { ThemeProvider } from "@/Theme/ThemeProvider";
import { AuthProvider } from "@/context/AuthContext";
import { TranscriptLogProvider } from "@/context/TranscriptLogContext";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
          <AuthProvider>
            <TranscriptLogProvider>
              {children}
            </TranscriptLogProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
