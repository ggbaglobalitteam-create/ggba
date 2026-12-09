"use client";

import React from "react";
import { SessionProvider } from "next-auth/react";
import { AnalyticsTracker } from "@/components/analytics/AnalyticsTracker";
import AnalyticsListener from "@/components/analytics/AnalyticsListener";
import FaqChatbot from "@/components/ai/FaqChatbot";
import WhatsAppSupportPopup from "@/components/layout/WhatsAppSupportPopup";

export default function RootProviders({
  children,
  supportWhatsAppNumber,
}: {
  children: React.ReactNode;
  supportWhatsAppNumber?: string;
}) {
  return (
    <SessionProvider>
      <AnalyticsTracker />
      <AnalyticsListener />
      {children}
      <WhatsAppSupportPopup supportNumber={supportWhatsAppNumber} />
      <FaqChatbot />
    </SessionProvider>
  );
}
