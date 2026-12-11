"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Button } from "./Button";
import { Modal } from "./Modal";

type Confirmation = { message: string; action: string };
const ConfirmContext = createContext<(message: string, action: string) => Promise<boolean>>(
    async () => false,
);

export function useConfirmAction() {
    return useContext(ConfirmContext);
}

export function ConfirmActionProvider({ children }: { children: ReactNode }) {
    const pathname = usePathname();
    const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
    const resolvePending = useRef<((confirmed: boolean) => void) | null>(null);

    useEffect(() => {
        setConfirmation(null);
        return () => {
            resolvePending.current?.(false);
            resolvePending.current = null;
        };
    }, [pathname]);

    function confirm(message: string, action: string) {
        if (resolvePending.current) return Promise.resolve(false);
        return new Promise<boolean>((resolve) => {
            resolvePending.current = resolve;
            setConfirmation({ message, action });
        });
    }

    function finish(confirmed: boolean) {
        resolvePending.current?.(confirmed);
        resolvePending.current = null;
        setConfirmation(null);
    }

    return (
        <ConfirmContext.Provider value={confirm}>
            {children}
            {confirmation && (
                <Modal isOpen onClose={() => finish(false)} title="Confirm action" size="sm"
                    closeOnBackdrop={false}
                    footer={
                        <>
                            <Button type="button" variant="outline" onClick={() => finish(false)}>Go back</Button>
                            <Button type="button" variant="danger" onClick={() => finish(true)}>{confirmation.action}</Button>
                        </>
                    }>
                    <p className="text-sm text-ggba-muted">{confirmation.message}</p>
                </Modal>
            )}
        </ConfirmContext.Provider>
    );
}
