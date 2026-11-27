"use client";

import React from "react";
import { SessionProvider } from "next-auth/react";
import { AnalyticsTracker } from "@/components/analytics/AnalyticsTracker";
import AnalyticsListener from "@/components/analytics/AnalyticsListener";
import FaqChatbot from "@/components/ai/FaqChatbot";

export default function RootProviders({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <AnalyticsTracker />
      <AnalyticsListener />
      {children}
      <FaqChatbot />
    </SessionProvider>
  );
}
