// A small pixel panorama. Build the stepped silhouettes once, in SVG units,
// so the illustration needs neither a raster download nor client-side drawing.
function ridge(points: [number, number][]) {
  let path = "";
  let last = -1;
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1]!;
    const [end, height] = points[i]!;
    for (let j = x; j < end; j++) {
      const top = Math.round(y + (height - y) * (j - x) / (end - x));
      if (top !== last) path += last < 0 ? `M${j} ${top}` : `H${j}V${top}`;
      last = top;
    }
  }
  return path + `H${points[points.length - 1]![0]}V57H${points[0]![0]}Z`;
}

const distant = ridge([[12,56],[39,43],[46,45],[66,29],[71,33],[78,27],[95,41],[110,32],[114,34],[135,19],[141,25],[144,24],[165,42],[184,36],[200,50]]);
const near = ridge([[0,57],[25,51],[48,39],[54,41],[60,38],[77,47],[86,45],[104,52],[123,44],[129,45],[155,32],[161,35],[176,26],[200,42]]);
const bank = ridge([[0,57],[25,54],[41,49],[62,52],[87,57],[127,57],[151,51],[169,49],[187,45],[200,48]]);

function pine(x: number, y: number, h: number) {
  let path = `M${x} ${y}v-${h}h1v${h}z`;
  for (let n = 2; n < h - 2; n++) {
    const w = Math.floor(n / 6 + n % 5 / 2);
    path += `M${x-w} ${y-h+n}h${2*w+1}v1H${x-w}z`;
  }
  return path;
}

const trees = [[21,55,8],[30,54,14],[37,53,24],[43,51,13],[49,53,19],[57,53,9],
  [149,53,11],[156,53,16],[162,52,10],[168,51,27],[175,51,18],[183,49,39],[191,50,24],[198,50,32]]
  .map(([x,y,h]) => pine(x!, y!, h!)).join("");

export function Landscape() {
  return (
    <svg class="landscape" viewBox="0 0 200 57" aria-hidden="true" shape-rendering="crispEdges">
      <path fill="currentColor" d="M37 23h2v2h-2zM59 12h1v1h-1zM123 8h1v1h-1zM163 12h2v2h-2zM85 5h1v1h-1zM145 16h1v1h-1z"/>
      <path fill="#ff803b" d="M95 11h10v1h3v2h3v2h2v3h2v3h1v4H84v-4h1v-3h2v-3h2v-2h3v-2h3zM84 27h32v4H84zM85 32h30v3H85zM87 37h26v2H87zM90 41h20v1H90z"/>
      <path fill="currentColor" d="M50 20h4v1h2v1h2v-1h2v-1h4v1h-3v1h-2v2h-4v-2h-2v-1h-3zM70 15h3v1h3v-1h3v1h-2v1h-1v1h-3v-1h-1v-1h-2z"/>
      <path fill="var(--far)" d={distant}/>
      <path fill="var(--near)" d={near}/>
      <path fill="var(--trees)" d={bank + trees}/>
    </svg>
  );
}
