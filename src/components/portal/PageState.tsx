import { AlertCircle, Inbox } from "lucide-react";

export function PageState({ title, description, tone = "empty", action }: {
    title: string;
    description?: string;
    tone?: "empty" | "error";
    action?: React.ReactNode;
}) {
    const Icon = tone === "error" ? AlertCircle : Inbox;
    return (
        <div role={tone === "error" ? "alert" : "status"} className="ui-page-state" data-tone={tone}>
            <Icon aria-hidden="true" className="h-6 w-6" />
            <p className="font-semibold text-ggba-navy">{title}</p>
            {description && <p className="max-w-md text-sm text-ggba-muted">{description}</p>}
            {action}
        </div>
    );
}

export function ListSkeleton({ label, rows = 3 }: { label: string; rows?: number }) {
    return (
        <div role="status" aria-label={label} className="grid min-w-0 gap-3">
            {Array.from({ length: rows }, (_, index) => (
                <div key={index} aria-hidden="true" className="ui-skeleton-row">
                    <span className="ui-skeleton" />
                    <span className="ui-skeleton" />
                </div>
            ))}
        </div>
    );
}
