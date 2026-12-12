/**
 * One-time WebGL capability check for the 3D sky.
 *
 * Exposed as an external store so a client component can read it without
 * setting state from an effect. The server snapshot is "unknown" and renders
 * a loading placeholder, avoiding a hydration mismatch between a server that
 * cannot inspect the GPU and a browser that can.
 */

export type WebGLSupport = "unknown" | "supported" | "unsupported";

let cached: WebGLSupport | null = null;

export function getWebGLSupport(): WebGLSupport {
  if (cached !== null) return cached;

  if (typeof document === "undefined") return "unknown";

  try {
    const canvas = document.createElement("canvas");
    // Three.js r187 only supports WebGL2; a WebGL1-only browser must get the
    // explanatory fallback rather than a canvas that fails on the first frame.
    const context = canvas.getContext("webgl2");

    cached = context ? "supported" : "unsupported";

    // Release the probe context immediately; some mobile browsers limit the
    // number of live WebGL contexts.
    if (context && "getExtension" in context) {
      context.getExtension("WEBGL_lose_context")?.loseContext();
    }
  } catch {
    cached = "unsupported";
  }

  return cached;
}

export function subscribeWebGLSupport(): () => void {
  return () => {};
}

export function getWebGLSupportServerSnapshot(): WebGLSupport {
  return "unknown";
}
