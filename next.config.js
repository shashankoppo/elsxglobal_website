/** @type {import('next').NextConfig} */
const nextConfig = {
  // Next 13.5.9 — transpile workspace packages (available since Next 13.0)
  transpilePackages: ['@vaulthost/contracts', '@vaulthost/platform-kit'],
  eslint: {
    // ESLint is enforced in CI (npm run lint). ESLint errors must not be
    // ignored during builds — they catch real bugs.
    ignoreDuringBuilds: false,
  },
  typescript: {
    // TypeScript is enforced in CI (npm run typecheck). TypeScript errors must
    // not be ignored during builds — they catch real bugs.
    ignoreBuildErrors: false,
  },
  images: {
    // Re-enabled Next.js image optimization for better performance
    remotePatterns: [
      { protocol: 'https', hostname: '**' },
    ],
  },
  trailingSlash: true,
  skipTrailingSlashRedirect: true,
  async redirects() {
    return [
      { source: '/status', destination: '/vaulthost/status/', permanent: false },
      { source: '/status/', destination: '/vaulthost/status/', permanent: false },
      { source: '/deal-room', destination: '/vaulthost/deal-room/', permanent: false },
      { source: '/deal-room/', destination: '/vaulthost/deal-room/', permanent: false },
      { source: '/vaulthost/vdr', destination: '/vaulthost/deal-room/', permanent: false },
      { source: '/vaulthost/vdr/', destination: '/vaulthost/deal-room/', permanent: false },
      { source: '/vaulthost/downloads', destination: '/docs/developer/', permanent: false },
      { source: '/vaulthost/downloads/', destination: '/docs/developer/', permanent: false },
      { source: '/portal/services', destination: '/portal/service/', permanent: false },
      { source: '/portal/services/', destination: '/portal/service/', permanent: false },
      { source: '/locations/noida', destination: '/locations/', permanent: false },
      { source: '/locations/noida/', destination: '/locations/', permanent: false },
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'elsxglobal.com' }],
        destination: 'https://www.elsxglobal.com/:path*',
        permanent: true,
      },
    ];
  },
  async rewrites() {
    // Browser calls this site (/auth, /rest, /storage, /realtime). Always proxy
    // those to the Docker gateway. A public SUPABASE_URL baked at build time
    // would loop the request back into this app and every screen would be empty.
    const configured = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
    const supabaseGateway =
      configured.startsWith('http://') && !/elsxglobal\.com/i.test(configured)
        ? configured
        : 'http://api-gw:8000';
    return [
      {
        source: '/auth/v1/:path*',
        destination: `${supabaseGateway}/auth/v1/:path*`,
      },
      {
        source: '/rest/v1/:path*',
        destination: `${supabaseGateway}/rest/v1/:path*`,
      },
      {
        source: '/storage/v1/:path*',
        destination: `${supabaseGateway}/storage/v1/:path*`,
      },
      {
        // WebSocket rewrite — Next.js rewrites support WS upgrade passthrough
        source: '/realtime/v1/:path*',
        destination: `${supabaseGateway}/realtime/v1/:path*`,
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()' },
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-eval' 'unsafe-inline' https://checkout.razorpay.com https://api.razorpay.com",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' https://fonts.gstatic.com data:",
              "img-src 'self' data: blob: https:",
              "connect-src 'self' https://*.elsxglobal.com wss://*.elsxglobal.com https://*.supabase.co wss://*.supabase.co https://api.razorpay.com https://checkout.razorpay.com https://lottie.host",
              "frame-src https://api.razorpay.com https://checkout.razorpay.com https://*.elsxglobal.com",
              "object-src 'none'",
              "base-uri 'self'",
            ].join('; '),
          },
        ],
      },
    ];
  },
  experimental: {
    // Windows EAGAIN workaround — only applied on Windows hosts
    ...(process.platform === 'win32'
      ? { workerThreads: false, cpus: 4 }
      : {}),
    // Keep native and large server SDKs out of the SWC compile. Next 13's
    // compiler aborts on some of their generated JavaScript.
    serverComponentsExternalPackages: [
      'ssh2',
      'posthog-node',
      '@posthog/mcp',
      'nodemailer',
      'web-push',
    ],
  },
  webpack: (config) => {
    if (process.platform === 'win32') {
      config.cache = false;
      // Force serial processing to reduce concurrent fs calls (Windows workaround)
      config.parallelism = 1;
    }
    // web-push optionally requires the native `kerberos` module for negotiate proxies.
    // It is not installed. Keep the package out of the webpack graph.
    config.resolve = config.resolve || {};
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      kerberos: false,
    };
    const current = config.externals;
    config.externals = [
      ...(Array.isArray(current) ? current : current ? [current] : []),
      'ssh2',
      'nodemailer',
      'web-push',
    ];
    return config;
  },
};

module.exports = nextConfig;
