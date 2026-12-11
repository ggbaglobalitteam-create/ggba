"use client";

import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { Button } from "./Button";

interface ModalProps {
    isOpen: boolean;
    onClose: () => void;
    title: React.ReactNode;
    description?: React.ReactNode;
    children: React.ReactNode;
    toolbar?: React.ReactNode;
    footer?: React.ReactNode;
    size?: "sm" | "md" | "lg" | "xl";
    mobileFullScreen?: boolean;
    closeDisabled?: boolean;
    closeOnBackdrop?: boolean;
    bodyClassName?: string;
}

const widths = { sm: "max-w-md", md: "max-w-lg", lg: "max-w-3xl", xl: "max-w-5xl" };

export function Modal({
    isOpen, onClose, title, description, children, toolbar, footer, size = "md",
    mobileFullScreen = false, closeDisabled = false, closeOnBackdrop = true, bodyClassName = "",
}: ModalProps) {
    const ref = useRef<HTMLDialogElement>(null);
    const titleId = useId();
    const descriptionId = useId();

    useEffect(() => {
        const dialog = ref.current;
        if (!dialog || !isOpen) return;
        const opener = document.activeElement;
        dialog.showModal();
        return () => {
            if (dialog.open) dialog.close();
            // React can remove the dialog before native focus restoration runs.
            if (document.activeElement === document.body && opener instanceof HTMLElement && opener.isConnected) {
                opener.focus({ preventScroll: true });
            }
        };
    }, [isOpen]);

    if (!isOpen) return null;

    return (
        <dialog ref={ref}
            aria-labelledby={titleId}
            aria-describedby={description ? descriptionId : undefined}
            onCancel={(event) => {
                event.preventDefault();
                if (!closeDisabled) onClose();
            }}
            onClick={(event) => {
                if (event.target === event.currentTarget && closeOnBackdrop && !closeDisabled) onClose();
            }}
            className={`ui-dialog ${widths[size]} ${mobileFullScreen ? "ui-dialog--mobile-full" : ""}`}>
            <div className="ui-dialog-panel">
                <header className="ui-dialog-header">
                    <div className="min-w-0">
                        <h2 id={titleId} className="ui-dialog-title">{title}</h2>
                        {description && <div id={descriptionId} className="ui-dialog-description">{description}</div>}
                    </div>
                    <Button type="button" variant="ghost" size="icon" aria-label="Close dialog"
                        onClick={onClose} disabled={closeDisabled}>
                        <X aria-hidden="true" className="h-5 w-5" />
                    </Button>
                </header>
                {toolbar && <div className="ui-dialog-toolbar">{toolbar}</div>}
                <div className={`ui-dialog-body ${bodyClassName}`}>{children}</div>
                {footer && <footer className="ui-dialog-footer">{footer}</footer>}
            </div>
        </dialog>
    );
}
