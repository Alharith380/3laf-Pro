import type { Metadata } from "next";
import { BRAND_NAME } from "../shared/lib/brand";
import "./globals.css";

export const metadata: Metadata = {
  title: BRAND_NAME,
  description: `منصة ${BRAND_NAME} لإدارة التجارة والحبوب`,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}