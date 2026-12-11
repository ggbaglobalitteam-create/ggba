import React from "react";
import { RoleProvider } from "@/context/RoleContext";
import { ConfirmActionProvider } from "@/components/portal/ConfirmAction";

export default function PortalRootLayout({ children }: { children: React.ReactNode }) {
    return (
        <RoleProvider><ConfirmActionProvider>{children}</ConfirmActionProvider></RoleProvider>
    );
}
