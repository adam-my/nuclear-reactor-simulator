import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// W95FA by Alina Sava, SIL Open Font License
const w95 = localFont({
  src: "./fonts/W95FA.woff",
  variable: "--font-w95",
});

export const metadata: Metadata = {
  title: "Reactor Control",
  description: "A playable nuclear power plant simulator",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${w95.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
