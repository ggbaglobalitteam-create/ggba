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
}

const alignClass: Record<NonNullable<TableColumn['align']>, string> = {
    left: 'text-left',
    center: 'text-center',
    right: 'text-right',
};

export function Table({
    columns,
    children,
    className = '',
    minWidth,
    layout = 'fixed',
}: TableProps) {
    const normalized: TableColumn[] = columns.map((col) =>
        typeof col === 'string' ? { label: col } : col
    );

    return (
        <div className={`w-full min-w-0 max-w-full overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-sm ${className}`}>
            <table
                className={`portal-table w-full text-left text-sm text-gray-600 ${layout === 'auto' ? 'portal-table--auto' : ''}`}
                style={minWidth ? { minWidth } : undefined}
            >
                <colgroup>
                    {normalized.map((col, idx) => (
                        <col key={idx} style={col.width ? { width: col.width } : undefined} />
                    ))}
                </colgroup>
                <thead className="bg-[#F6F8FB]/80 text-gray-500 uppercase font-semibold text-xs border-b border-gray-100">
                    <tr>
                        {normalized.map((col, idx) => (
                            <th
                                key={idx}
                                className={`px-6 py-4 tracking-wider ${alignClass[col.align ?? 'left']}`}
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
        </div>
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
        <td className={`px-6 py-4 align-middle ${className}`} colSpan={colSpan}>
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
