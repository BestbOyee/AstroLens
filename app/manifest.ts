import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AstroLens",
    short_name: "AstroLens",
    description:
      "What you can realistically observe tonight, calculated for your location and measured horizon.",
    start_url: "/",
    display: "standalone",
    background_color: "#080d19",
    theme_color: "#080d19",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
