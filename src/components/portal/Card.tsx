import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
    children: React.ReactNode;
    noPadding?: boolean;
}

export function Card({ children, className = '', noPadding = false, ...props }: CardProps) {
    return (
        <div
            className={`ui-card ${noPadding ? '' : 'ui-card--padded'} ${className}`}
            {...props}
        >
            {children}
        </div>
    );
}
