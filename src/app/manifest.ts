import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: "QUITT", short_name: "QUITT", description: "Divide gastos y queda en cero con los demás.",
    lang: "es-CO", start_url: "/", scope: "/", display: "standalone", categories: ["finance"],
    background_color: "#f2f2f7", theme_color: "#f2f2f7",
    // Itself, so that the page to install it can tell when it already is.
    related_applications: [{ platform: "webapp", url: "/manifest.webmanifest", id: "/" }],
    icons: [
      { src: "/icono-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icono-512.png", sizes: "512x512", type: "image/png" },
      // Android cuts this one to the shape of its own icons.
      { src: "/icono-recortable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
