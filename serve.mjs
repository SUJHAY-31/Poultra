import { fileURLToPath } from "node:url";
import { serve } from "srvx";
import { serveStatic } from "srvx/static";
import app from "./dist/server/server.js";

const assets = serveStatic({ dir: fileURLToPath(new URL("./dist/client/", import.meta.url)) });
const hostname = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 3000);

serve({
  hostname,
  port,
  async fetch(request) {
    const path = new URL(request.url).pathname;
    const response = await assets(request, () => app.fetch(request));
    if (path === "/manifest.webmanifest" && response.ok) {
      response.headers.set("Content-Type", "application/manifest+json; charset=utf-8");
    }
    return response;
  },
});
