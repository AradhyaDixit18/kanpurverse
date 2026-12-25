import type { MetadataRoute } from "next";
/** Put on the home screen the game opens like an app: no address bar, always sideways. */
export default function manifest(): MetadataRoute.Manifest {
  return { name: "Kanpur Chronicles", short_name: "Kanpur", description: "An open-world story in the streets of Kanpur.", start_url: "/play", scope: "/", display: "fullscreen", display_override: ["fullscreen", "standalone"], orientation: "landscape", background_color: "#0b0b0d", theme_color: "#0b0b0d", categories: ["games"], icons: [{ src: "/icon", sizes: "512x512", type: "image/png", purpose: "any" }, { src: "/apple-icon", sizes: "180x180", type: "image/png" }] };
}
