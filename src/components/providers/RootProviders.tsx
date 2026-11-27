"use client";

import React from "react";
import { SessionProvider } from "next-auth/react";
import { AnalyticsTracker } from "@/components/analytics/AnalyticsTracker";

export default function RootProviders({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <AnalyticsTracker />
      {children}
    </SessionProvider>
  );
}
