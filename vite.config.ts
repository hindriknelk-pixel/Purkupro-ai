import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["apple-touch-icon.png", "badge.svg", "badge.png", "hero.jpg", "favicon.png"],
      manifest: {
        name: "PurkuPro AI",
        short_name: "PurkuPro",
        description: "Tunnit, koneet, korjaukset ja chat",
        theme_color: "#0f0f0e",
        background_color: "#0f0f0e",
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: { navigateFallbackDenylist: [/^\/functions/, /^\/api\//], importScripts: ["/push-sw.js"] },
    }),
  ],
});
