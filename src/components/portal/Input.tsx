import React from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
    label?: React.ReactNode;
    error?: string;
    icon?: React.ReactNode;
}

export function Input({ label, error, icon, className = '', id, ...props }: InputProps) {
    const inputId = id || (typeof label === 'string' ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

    return (
        <div className="w-full">
            {label && (
                <label htmlFor={inputId} className="flex items-center gap-1 text-sm font-medium text-gray-700 mb-1.5">
                    {label} {props.required && <span className="text-rose-500">*</span>}
                </label>
            )}
            <div className="relative rounded-md shadow-sm">
                {icon && (
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                        {icon}
                    </div>
                )}
                <input
                    id={inputId}
                    className={`form-control ${icon ? 'pl-10' : ''} ${
                        error ? 'border-rose-300 text-rose-900 placeholder-rose-300 focus:border-rose-500 focus:ring-rose-500/20' : ''
                    } ${className}`}
                    {...props}
                />
            </div>
            {error && <p className="mt-1.5 text-sm text-rose-600">{error}</p>}
        </div>
    );
}
