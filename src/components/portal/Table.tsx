import React from 'react';

export interface TableColumn {
    label: React.ReactNode;
    /** Preferred column width (e.g. '18rem', '20%'). Applied through <col>. */
    width?: string;
    align?: 'left' | 'center' | 'right';
}

interface TableProps {
    columns: (string | TableColumn)[];
    children: React.ReactNode;
    className?: string;
    /**
     * Minimum width of the table itself. When the available space is narrower
     * the wrapper scrolls horizontally, so the pages never overflow.
     */
    minWidth?: string;
    /** `auto` lets columns follow their content instead of the fixed layout. */
    layout?: 'fixed' | 'auto';
    label?: string;
}

const alignClass: Record<NonNullable<TableColumn['align']>, string> = {
    left: 'text-left',
    center: 'text-center',
    right: 'text-right',
};

export function TableScroll({ children, label, className = '' }: {
    children: React.ReactNode;
    label?: string;
    className?: string;
}) {
    return (
        <div role={label ? "region" : undefined} aria-label={label}
            tabIndex={label ? 0 : undefined}
            className={`portal-table-scroll w-full min-w-0 max-w-full overflow-x-auto overscroll-x-contain rounded-xl border border-ggba-border bg-white ${className}`}>
            {children}
        </div>
    );
}

export function Table({
    columns,
    children,
    className = '',
    minWidth,
    layout = 'fixed',
    label = 'Data table',
}: TableProps) {
    const normalized: TableColumn[] = columns.map((col) =>
        typeof col === 'string' ? { label: col } : col
    );

    const tableWidth = minWidth ?? (normalized.length >= 5 ? `${8 * normalized.length}rem` : undefined);

    return (
        <TableScroll label={tableWidth ? label : undefined} className={className}>
            <table
                className={`portal-table w-full text-left text-sm text-gray-600 ${layout === 'auto' ? 'portal-table--auto' : ''}`}
                aria-label={label}
                style={tableWidth ? { minWidth: tableWidth } : undefined}
            >
                <colgroup>
                    {normalized.map((col, idx) => (
                        <col key={idx} style={col.width ? { width: col.width } : undefined} />
                    ))}
                </colgroup>
                <thead className="bg-ggba-canvas text-ggba-muted font-semibold text-xs border-b border-ggba-border">
                    <tr>
                        {normalized.map((col, idx) => (
                            <th
                                key={idx}
                                scope="col"
                                className={`px-3 py-3 sm:px-4 ${alignClass[col.align ?? 'left']}`}
                            >
                                {col.label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                    {children}
                </tbody>
            </table>
        </TableScroll>
    );
}

export function TableRow({ children, className = '' }: { children: React.ReactNode, className?: string }) {
    return (
        <tr className={`hover:bg-[#F6F8FB]/50 transition-colors group ${className}`}>
            {children}
        </tr>
    );
}

export function TableCell({ children, className = '', colSpan }: { children: React.ReactNode, className?: string, colSpan?: number }) {
    return (
        <td className={`px-3 py-3 align-middle sm:px-4 ${className}`} colSpan={colSpan}>
            {children}
        </td>
    );
}

/** Horizontal group of row actions that wraps instead of overflowing its column. */
export function TableActions({ children, className = '' }: { children: React.ReactNode, className?: string }) {
    return (
        <div className={`flex flex-wrap items-center gap-2 ${className}`}>
            {children}
        </div>
    );
}
