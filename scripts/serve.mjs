// Serves the local replica of the chat site at http://127.0.0.1:4173.
// Build the dev variant first: TS_DEV=1 bun run build
import { file } from "bun";

const port = Number(process.env.PORT ?? 4173);

Bun.serve({
  port,
  fetch(request) {
    const url = new URL(request.url);
    const target = url.pathname.startsWith("/chat") ? "test/site/chat.html" : "test/site/index.html";
    return new Response(file(target), {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    });
  },
});

console.log(`replica running at http://127.0.0.1:${port}/  (load the dev build of dist/)`);
