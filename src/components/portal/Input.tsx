import React, { useId } from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
    label?: React.ReactNode;
    error?: string;
    icon?: React.ReactNode;
}

export function Input({ label, error, icon, className = '', id, 'aria-describedby': description, 'aria-invalid': invalid, ...props }: InputProps) {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const errorId = error ? `${inputId}-error` : undefined;

    return (
        <div className="w-full min-w-0">
            {label && (
                <label htmlFor={inputId} className="flex items-center gap-1 text-sm font-medium text-gray-700 mb-1.5">
                    {label} {props.required && <span aria-hidden="true" className="text-rose-600">*</span>}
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
                    aria-invalid={error ? true : invalid}
                    aria-describedby={[description, errorId].filter(Boolean).join(" ") || undefined}
                    className={`form-control ${icon ? 'pl-10' : ''} ${
                        error ? 'border-rose-300 text-rose-900 placeholder-rose-300 focus:border-rose-500 focus:ring-rose-500/20' : ''
                    } ${className}`}
                    {...props}
                />
            </div>
            {error && <p id={errorId} className="ui-wrap mt-1.5 text-sm text-rose-700">{error}</p>}
        </div>
    );
}
