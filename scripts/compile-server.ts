const outfile = "./.output/reader";
const result = await Bun.build({
  entrypoints: [
    "./scripts/reader.mjs",
    // Defuddle loads this dynamically via createRequire.
    "./.output/server/node_modules/turndown/lib/turndown.cjs.js",
  ],
  target: "bun",
  minify: true,
  compile: {
    outfile,
    aot: true,
    functionSource: false,
    trim: {
      // Dynamic imports make automatic trimming conservative. These overrides
      // bypass detection: exercise the binary in CI after dependency updates.
      // Keep SQLite (distinct from SQL), native addons, spawn and all locales.
      remove: [
        "bundler",
        "test",
        "ffi",
        "webassembly",
        "sql",
        "redis",
        "s3",
        "shell",
        "inspector",
        "profiler",
        "websocket",
        "intl-segmenter",
      ],
      log: true,
    },
  },
});
if (!result.success) throw new AggregateError(result.logs, "Reader compilation failed");
const trim = result.logs.find((log) => log.message.includes("compile.trim:"));
if (trim) console.log(trim.message);
console.log(`${outfile}: ${Bun.file(outfile).size} bytes`);
