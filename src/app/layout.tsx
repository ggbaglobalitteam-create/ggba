import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import SiteContent from "@/components/layout/SiteContent";
import RootProviders from "@/components/providers/RootProviders";
import { portalSidebarInit } from "@/lib/portalSidebar";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL('https://www.ggbaglobal.com'),
  title: "GGBA Global | Investments; Business; Education.",
  description: "Your trusted partner for international services across multiple regions",
  keywords: "digital transformation, AI automation, enterprise consulting, cloud architecture, cybersecurity, data analytics, corporate strategy, technology advisory, global consultancy, IT modernization",
  openGraph: {
    title: "GGBA Global | Investments; Business; Education.",
    description: "Your trusted partner for international services across multiple regions",
    url: "https://Ggbaglobal.example.com",
    siteName: "Ggba Global",
    images: [{ url: "/og-image.jpg" }],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "GGBA Global | Investments; Business; Education.",
    description: "Your trusted partner for international services across multiple regions",
    images: ["/og-image.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const supportWhatsAppNumber =
    process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP_NUMBER ||
    process.env.SUPPORT_WHATSAPP_NUMBER ||
    "";

  return (
    <html lang="en" className="scroll-smooth" suppressHydrationWarning>
      <head>
        {/* Apply the saved desktop width before the browser paints the portal. */}
        <script dangerouslySetInnerHTML={{ __html: portalSidebarInit }} />
      </head>
      <body className={`${inter.className} antialiased selection:bg-accent selection:text-white bg-background text-foreground`}>
        <RootProviders supportWhatsAppNumber={supportWhatsAppNumber}>
          <Header />
          <SiteContent>{children}</SiteContent>
          <Footer />
        </RootProviders>
      </body>
    </html>
  );
}
