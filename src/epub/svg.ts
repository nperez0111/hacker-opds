import type { ResvgRenderOptions } from "@resvg/resvg-js";
import { fileURLToPath } from "node:url";

// Remote SVG filters can panic inside resvg's native addon. A Rust abort is
// not a JavaScript exception: neither try/catch nor a worker thread protects
// the server. Keep that native code in a disposable OS process instead.
function workerCommand(): string[] {
  if (Bun.isStandaloneExecutable) return [process.execPath, "svg"];
  // Nitro emits this module in server/_chunks and build-ops in server/scripts.
  // Both run the bundled worker. In development Bun can run its source directly.
  const worker = import.meta.filename.endsWith(".mjs")
    ? "../scripts/svg-worker.mjs"
    : "../../scripts/svg-worker.ts";
  return [process.execPath, fileURLToPath(new URL(worker, import.meta.url))];
}

/** Run a disposable rasterizer, bounding both execution time and output. */
export async function runRasterizer(
  command: string[],
  input: Uint8Array,
  timeoutMs = 15000,
  maxOutputBytes = 64 * 1024 * 1024,
): Promise<Uint8Array<ArrayBuffer>> {
  const child = Bun.spawn(command, {
    stdin: input,
    stdout: "pipe",
    stderr: "ignore",
    timeout: timeoutMs,
    killSignal: "SIGKILL",
  });
  try {
    const chunks: Uint8Array[] = [];
    let size = 0;
    const reader = child.stdout.getReader();
    while (true) {
      const { done, value: chunk } = await reader.read();
      if (done) break;
      size += chunk.byteLength;
      if (size > maxOutputBytes) throw new Error("SVG rasterizer output exceeds limit");
      chunks.push(chunk);
    }
    const code = await child.exited;
    if (code !== 0 || child.signalCode) {
      throw new Error(`SVG rasterizer failed (${child.signalCode || code})`);
    }
    if (!size) throw new Error("SVG rasterizer produced no image");
    const output = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      output.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return output;
  } finally {
    if (child.exitCode === null) child.kill("SIGKILL");
    await child.exited;
  }
}

export function rasterizeSvg(
  svg: string,
  options: ResvgRenderOptions,
): Promise<Uint8Array<ArrayBuffer>> {
  return runRasterizer(workerCommand(), new TextEncoder().encode(JSON.stringify({ svg, options })));
}
