import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
    size?: 'sm' | 'md' | 'lg' | 'icon';
    fullWidth?: boolean;
    isLoading?: boolean;
}

export function Button({
    children,
    variant = 'primary',
    size = 'md',
    fullWidth = false,
    isLoading = false,
    className = '',
    disabled,
    ...props
}: ButtonProps) {
    const baseStyles = "inline-flex min-w-0 items-center justify-center gap-1.5 rounded-lg text-center font-semibold leading-snug transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#896522] disabled:cursor-not-allowed disabled:opacity-60";

    const variants = {
        primary: "bg-ggba-gold text-ggba-navy hover:bg-[#B8954F]",
        secondary: "border border-ggba-navy text-ggba-navy hover:bg-ggba-navy hover:text-white",
        outline: "border border-ggba-border bg-white text-ggba-navy hover:bg-ggba-canvas",
        ghost: "text-ggba-muted hover:bg-ggba-canvas hover:text-ggba-navy",
        danger: "bg-[#9C2934] text-white hover:bg-[#82242D]",
    };

    const sizes = {
        sm: "min-h-10 px-3 py-1.5 text-sm sm:min-h-9",
        md: "min-h-11 px-4 py-2 text-sm",
        lg: "min-h-12 px-5 py-2.5 text-base",
        icon: "h-11 w-11 shrink-0 p-0 sm:h-9 sm:w-9",
    };

    return (
        <button
            className={`
        ${baseStyles}
        ${variants[variant]}
        ${sizes[size]}
        ${fullWidth ? 'w-full' : ''}
        ${className}
      `}
            aria-busy={isLoading || undefined}
            disabled={disabled || isLoading}
            {...props}
        >
            {isLoading && (
                <svg aria-hidden="true" className="h-4 w-4 shrink-0 text-current motion-safe:animate-spin" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
            )}
            {children}
        </button>
    );
}
