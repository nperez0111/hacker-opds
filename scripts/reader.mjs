// Standalone entry point. Keep imports lazy: the server starts listening on
// import, and the health check and SVG worker must never open the database.
// compile:server also names turndown's CommonJS entry explicitly because
// Defuddle resolves it with createRequire at runtime.
const command = process.argv.splice(2, 1)[0] ?? "serve";
switch (command) {
  case "serve":
    await import("../.output/server/index.mjs");
    break;
  case "ingest":
    await import("../.output/server/scripts/ingest.mjs");
    break;
  case "reindex":
    await import("../.output/server/scripts/reindex.mjs");
    break;
  case "reset":
    await import("../.output/server/scripts/reset.mjs");
    break;
  case "health": {
    const response = await fetch(`http://127.0.0.1:${process.env.PORT || 3000}/healthz`);
    if (!response.ok || (await response.json()).status !== "ok") process.exitCode = 1;
    break;
  }
  case "svg":
    await import("../.output/server/scripts/svg-worker.mjs");
    break;
  default:
    console.error(`Unknown reader command: ${command}`);
    process.exitCode = 1;
}
