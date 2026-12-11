"use client";

import React from 'react';
import RegistrationNotice from '@/components/layout/RegistrationNotice';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
    return (
        <div className="min-h-dvh w-full bg-ggba-canvas flex font-sans">
            {/* Main Content Area */}
            <div className="grid w-full min-w-0 lg:grid-cols-2">
                {/* Left side - Auth Form */}
                <div className="flex min-w-0 flex-col justify-center py-4 pl-3 pr-10 sm:px-8 lg:px-12">
                    {/* Content */}
                    <div className="mx-auto w-full min-w-0 max-w-xl py-4">
                        {children}
                    </div>

                    {/* Regulatory disclosure */}
                    <div className="mt-2 px-2 pb-2">
                        <RegistrationNotice className="text-[#6B7280]" />
                    </div>
                </div>

                {/* Right side - Image with Branding Overlay */}
                <div className="relative hidden bg-ggba-navy lg:block">
                    <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: "url('/images/hero-1.jpg')" }}>
                        <div className="absolute inset-0 bg-gradient-to-br from-[#0F1B2D]/80 via-[#0F1B2D]/40 to-transparent mix-blend-multiply"></div>
                        <div className="absolute inset-0 bg-black/10"></div>

                        {/* Overlay Content */}
                        <div className="absolute inset-0 flex flex-col items-center justify-center p-20 text-white text-center z-10">
                            <h2 className="text-5xl xl:text-6xl font-bold mb-6 tracking-tight leading-[1.1]">The Future of <br /><span className="text-[#C6A96A]">Global Mobility</span></h2>
                            <div className="w-20 h-1 bg-[#C6A96A] rounded-full"></div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
