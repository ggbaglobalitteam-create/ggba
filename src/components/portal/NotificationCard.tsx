export function NotificationCard({ title, body, unread, timestamp, category, icon, actions }: {
    title: string;
    body?: string | null;
    unread: boolean;
    timestamp: React.ReactNode;
    category?: React.ReactNode;
    icon?: React.ReactNode;
    actions?: React.ReactNode;
}) {
    return (
        <article className="ui-notification" data-unread={unread}>
            {icon && <div className="ui-notification-icon" aria-hidden="true">{icon}</div>}
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ggba-muted">
                    {unread && <span className="font-semibold text-ggba-gold-text">Unread</span>}
                    {category}
                    {timestamp}
                </div>
                <h3 className="mt-1 text-sm font-semibold leading-snug text-ggba-navy">{title}</h3>
                {body && <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ggba-muted">{body}</p>}
            </div>
            {actions && <div className="ui-notification-actions">{actions}</div>}
        </article>
    );
}
