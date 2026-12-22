import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["sharp"],
  // sharp@0.35+ libvips .so is often missing from Vercel/Turbopack traces; keep the linux package in the bundle.
  outputFileTracingIncludes: {
    "/*": [
      "./node_modules/@img/sharp-libvips-linux-x64/**/*",
      "./node_modules/@img/sharp-linux-x64/**/*",
    ],
  },
  async redirects() {
    return [
      { source: "/courses", destination: "/programs", permanent: true },
      { source: "/courses/:id", destination: "/programs/:id", permanent: true },
      {
        source: "/courses/:id/lessons/:moduleId",
        destination: "/programs/:id?module=:moduleId",
        permanent: true,
      },
      {
        source: "/programs/:id/modules/:moduleId",
        destination: "/programs/:id?module=:moduleId",
        permanent: false,
      },
      { source: "/instructor", destination: "/programs/manage", permanent: true },
      { source: "/instructor/courses/new", destination: "/programs/new", permanent: true },
      {
        source: "/instructor/courses/:id/edit",
        destination: "/programs/:id/edit",
        permanent: true,
      },
      { source: "/instructor/programs/new", destination: "/programs/new", permanent: true },
      {
        source: "/instructor/programs/:id/edit",
        destination: "/programs/:id/edit",
        permanent: true,
      },
      {
        source: "/instructor/programs/:id/modules/:moduleId/edit",
        destination: "/programs/:id/edit/modules/:moduleId",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
