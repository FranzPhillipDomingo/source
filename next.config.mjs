/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ['192.168.100.238'],
  reactStrictMode: true,
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
