/** @type {import('next').NextConfig} */
const nextConfig = {
    experimental: {
        serverComponentsExternalPackages: ["pdfkit"],
        outputFileTracingIncludes: {
            "/api/applications/*": ["./src/lib/pdf/assets/DejaVuSans.ttf"],
            "/api/applications/*/form/pdf": ["./src/lib/pdf/assets/DejaVuSans.ttf"],
            "/api/agents/*/profile/pdf": ["./src/lib/pdf/assets/DejaVuSans.ttf"],
        },
    },
    eslint: {
        ignoreDuringBuilds: true,
    },
    typescript: {
        ignoreBuildErrors: true,
    },
    images: {
        remotePatterns: [
            {
                protocol: "https",
                hostname: "ssl.cdn-redfin.com",
            },
        ],
    },
};

export default nextConfig;
