import { Resvg } from "@resvg/resvg-js";

const { svg, options } = await new Response(Bun.stdin.stream()).json();
const renderer = new Resvg(svg, options);
if (renderer.width * renderer.height > 16000000) throw new Error("SVG exceeds pixel limit");
await Bun.write(Bun.stdout, renderer.render().asPng());
