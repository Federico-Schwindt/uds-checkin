import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "UDS Workstation",
    short_name: "UDS Shop",
    description: "Universal Driveshafts shop workstation: check-ins, work orders and the bench clock",
    start_url: "/",
    id: "/",
    // Standalone on phones (the iPhone knows no other); the shop tablets still go fullscreen through the override.
    display: "standalone",
    display_override: ["fullscreen", "standalone"],
    orientation: "any",
    background_color: "#ffffff",
    theme_color: "#1246ab",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
