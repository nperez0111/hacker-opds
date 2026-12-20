import { landscape } from "~/landscape";

export function Landscape() {
  const { stars, sun, birds, distant, near, foreground } = landscape;
  return (
    <svg class="landscape" viewBox="0 0 200 57" aria-hidden="true" shape-rendering="crispEdges">
      <path fill="currentColor" d={stars} />
      <path fill="#ff803b" d={sun} />
      <path fill="currentColor" d={birds} />
      <path fill="var(--far)" d={distant} />
      <path fill="var(--near)" d={near} />
      <path fill="var(--trees)" d={foreground} />
    </svg>
  );
}
