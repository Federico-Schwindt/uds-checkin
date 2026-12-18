/**
 * The shop's measuring drawings, drawn to the same rules as its measuring
 * guide: lengths run from the centre of a u-joint cross or from a flange face,
 * never from a yoke ear. The assistant picks one and fills in the numbers; it
 * never draws its own, so a drawing can only say what the guide says.
 *
 * No imports: this file runs in the browser, on the server and in a plain node
 * script that previews it.
 */

export type DiagramId = "one_piece_slip" | "one_piece_flange" | "two_piece" | "ujoint" | "angles" | "flange";

export type DiagramValues = Record<string, string | number | undefined>;

export type Diagram = { id: DiagramId; title: string; svg: string; notes: string[] };

/** The shop's u-joint chart: cap diameter and width across the caps, in inches. */
export const UJOINT_SERIES: Array<{ series: string; cap: number; width: number; ring: "Outside" | "Inside"; use: string }> = [
  { series: "1210", cap: 1.062, width: 2.625, ring: "Outside", use: "Small cars, light SUVs" },
  { series: "1310", cap: 1.062, width: 3.219, ring: "Outside", use: "Jeep, half-ton trucks" },
  { series: "1330", cap: 1.062, width: 3.622, ring: "Outside", use: "Half-ton trucks" },
  { series: "1350", cap: 1.188, width: 3.622, ring: "Outside", use: "3/4-ton, performance" },
  { series: "1410", cap: 1.188, width: 4.188, ring: "Outside", use: "One-ton, racing" },
  { series: "1480", cap: 1.375, width: 4.188, ring: "Outside", use: "One-ton, medium duty" },
  { series: "1550", cap: 1.375, width: 4.875, ring: "Outside", use: "Medium duty" },
  { series: "7260", cap: 1.078, width: 2.125, ring: "Inside", use: "Chrysler small" },
  { series: "7290", cap: 1.125, width: 2.625, ring: "Inside", use: "Chrysler large, Ram" },
  { series: "3R / S44", cap: 1.125, width: 2.556, ring: "Inside", use: "GM Saginaw" },
];

export const DIAGRAMS: Array<{ id: DiagramId; title: string; when: string; values: string }> = [
  {
    id: "one_piece_slip",
    title: "Measuring a one-piece shaft with a slip yoke",
    when: "One-piece shaft, slip yoke at the transmission, end yoke or flange at the axle.",
    values: "C (joint centre to joint centre), W (weld to weld), T (tube outside diameter)",
  },
  {
    id: "one_piece_flange",
    title: "Measuring a flange-to-flange shaft",
    when: "One-piece shaft that bolts to a flange at both ends, no slip yoke.",
    values: "C (flange face to flange face), W, T",
  },
  {
    id: "two_piece",
    title: "Measuring a two-piece shaft",
    when: "Two-piece shaft with a centre support bearing.",
    values: "A, B1, B2, C1, C2, W1, W2, T",
  },
  {
    id: "ujoint",
    title: "Measuring a u-joint and finding its series",
    when: "Identifying a u-joint from its cap diameter and width, or telling two series apart.",
    values: "cap, width (inches, as numbers), ring ('inside' or 'outside'), series (to highlight a row)",
  },
  {
    id: "angles",
    title: "Driveline operating angles",
    when: "Vibration, pinion angle, lift or lowering, checking that the two joint angles cancel.",
    values: "trans, shaft, pinion: degrees each slopes down toward the rear (negative when it slopes up)",
  },
  {
    id: "flange",
    title: "Measuring a flange yoke",
    when: "Identifying a flange yoke or companion flange: bolt circle, holes, pilot.",
    values: "holes (count), bcd, pilot, hole (inches), pilot_type ('male' or 'female')",
  },
];

const INK = "#0b1730";
const STEEL = "#dfe5ee";
const STEEL2 = "#b9c4d6";
const TUBE = "#eef2f7";
const BLUE = "#1246AB";
const RED = "#E11B22";
const GHOST = "#a3aec2";
const FONT = "font-family:var(--font-barlow),Barlow,Arial,sans-serif";

function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" })[c] as string)
    .slice(0, 24);
}
function val(values: DiagramValues, key: string): string {
  const v = values[key] ?? values[key.toLowerCase()] ?? values[key.toUpperCase()];
  if (v == null || v === "") return "";
  return typeof v === "number" ? String(v) : String(v).trim();
}
function num(values: DiagramValues, key: string): number | null {
  const n = parseFloat(val(values, key));
  return isFinite(n) ? n : null;
}
const f = (n: number) => (Math.round(n * 10) / 10).toString();

function frame(w: number, h: number, body: string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" style="${FONT};max-width:100%;height:auto;display:block">` +
    `<defs><marker id="dz-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M0,1 L10,5 L0,9 Z" fill="${BLUE}"/></marker></defs>` +
    `<rect width="${w}" height="${h}" fill="#fff"/>${body}</svg>`
  );
}

/** A label on a dimension line: the letter, and the number when one was given. */
function tag(x: number, y: number, letter: string, value: string): string {
  const text = value ? `${letter}  ${value}` : letter;
  const w = Math.max(34, text.length * 10.5 + 18);
  return (
    `<rect x="${f(x - w / 2)}" y="${f(y - 14)}" width="${f(w)}" height="28" fill="#fff"/>` +
    `<text x="${f(x)}" y="${f(y + 6.5)}" text-anchor="middle" font-size="19" fill="${BLUE}"><tspan font-weight="700">${esc(letter)}</tspan>` +
    (value ? `<tspan font-weight="500" fill="${INK}" dx="8">${esc(value)}</tspan>` : "") +
    `</text>`
  );
}

/** Horizontal dimension: two extension lines dropped from the part, an arrowed line between them. */
function dimH(x1: number, x2: number, y: number, fromY: number, letter: string, value: string): string {
  const dir = y > fromY ? 1 : -1;
  return (
    `<g stroke="${BLUE}" stroke-width="1" fill="none">` +
    `<line x1="${f(x1)}" y1="${f(fromY)}" x2="${f(x1)}" y2="${f(y + 7 * dir)}"/><line x1="${f(x2)}" y1="${f(fromY)}" x2="${f(x2)}" y2="${f(y + 7 * dir)}"/>` +
    `<line x1="${f(x1 + 1)}" y1="${f(y)}" x2="${f(x2 - 1)}" y2="${f(y)}" stroke-width="1.5" marker-start="url(#dz-a)" marker-end="url(#dz-a)"/></g>` +
    tag((x1 + x2) / 2, y, letter, value)
  );
}

function dimV(x: number, y1: number, y2: number, fromX: number, letter: string, value: string, labelX?: number): string {
  const dir = x > fromX ? 1 : -1;
  const lx = labelX ?? x + dir * (value ? 52 : 30);
  return (
    `<g stroke="${BLUE}" stroke-width="1" fill="none">` +
    `<line x1="${f(fromX)}" y1="${f(y1)}" x2="${f(x + 7 * dir)}" y2="${f(y1)}"/><line x1="${f(fromX)}" y1="${f(y2)}" x2="${f(x + 7 * dir)}" y2="${f(y2)}"/>` +
    `<line x1="${f(x)}" y1="${f(y1 + 1)}" x2="${f(x)}" y2="${f(y2 - 1)}" stroke-width="1.5" marker-start="url(#dz-a)" marker-end="url(#dz-a)"/></g>` +
    tag(lx, (y1 + y2) / 2, letter, value)
  );
}

/** A plain-words pointer to a feature. */
function note(x: number, y: number, tx: number, ty: number, text: string, anchor: "start" | "middle" | "end" = "middle"): string {
  const lineEndY = ty + (ty < y ? 7 : -17);
  return (
    `<line x1="${f(x)}" y1="${f(y)}" x2="${f(tx)}" y2="${f(lineEndY)}" stroke="${INK}" stroke-width="0.9"/>` +
    `<circle cx="${f(x)}" cy="${f(y)}" r="2.6" fill="${INK}"/>` +
    `<text x="${f(tx)}" y="${f(ty)}" text-anchor="${anchor}" font-size="16" fill="${INK}">${esc2(text)}</text>`
  );
}
function esc2(s: string): string {
  return s.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c] as string);
}

/** The reference a length is taken from: the centre of the cross. */
function centre(x: number, y: number): string {
  return (
    `<g stroke="${RED}" stroke-width="1.6" fill="none"><circle cx="${f(x)}" cy="${f(y)}" r="5.5"/>` +
    `<line x1="${f(x - 15)}" y1="${f(y)}" x2="${f(x + 15)}" y2="${f(y)}"/><line x1="${f(x)}" y1="${f(y - 15)}" x2="${f(x)}" y2="${f(y + 15)}"/></g>`
  );
}

/** A u-joint seen from the side: one yoke's ear facing you, the other yoke's ears above and below. */
function joint(x: number, cy: number, earOn: "left" | "right"): string {
  const s = earOn === "left" ? 1 : -1;
  return (
    `<g transform="translate(${f(x)},${f(cy)}) scale(${s},1)" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round">` +
    `<path d="M-14,-44 L16,-44 L34,-18 L50,-18 L50,18 L34,18 L16,44 L-14,44 L-14,26 L6,26 L14,12 L14,-12 L6,-26 L-14,-26 Z" fill="${STEEL}"/>` +
    `<rect x="-10" y="-50" width="20" height="7" fill="${STEEL2}"/><rect x="-10" y="43" width="20" height="7" fill="${STEEL2}"/>` +
    `<rect x="-7" y="-27" width="14" height="54" fill="${STEEL2}"/>` +
    `<path d="M-50,-18 L-9,-18 A20 20 0 1 1 -9,18 L-50,18 Z" fill="${STEEL}"/>` +
    `<circle r="11" fill="#fff"/><circle r="3.5" fill="${STEEL2}" stroke="none"/></g>`
  );
}

function tube(x1: number, x2: number, cy: number, r: number): string {
  return (
    `<rect x="${f(x1)}" y="${f(cy - r)}" width="${f(x2 - x1)}" height="${2 * r}" fill="${TUBE}" stroke="${INK}" stroke-width="1.6"/>` +
    `<line x1="${f(x1 + 6)}" y1="${f(cy - r + 9)}" x2="${f(x2 - 6)}" y2="${f(cy - r + 9)}" stroke="#fff" stroke-width="4"/>`
  );
}
/** The tapered neck of a weld yoke and its weld seam; `side` is where the tube is. */
function weldNeck(x: number, cy: number, r: number, side: "right" | "left"): string {
  const d = side === "right" ? 1 : -1;
  return (
    `<path d="M${f(x)},${cy - 18} L${f(x + 24 * d)},${cy - r} L${f(x + 24 * d)},${cy + r} L${f(x)},${cy + 18} Z" fill="${STEEL}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>` +
    `<rect x="${f(d === 1 ? x + 24 : x - 32)}" y="${cy - r - 3}" width="8" height="${2 * r + 6}" rx="3" fill="${STEEL2}" stroke="${INK}" stroke-width="1.4"/>`
  );
}
function ghost(d: string, label: string, lx: number, ly: number): string {
  return (
    `<path d="${d}" fill="#f5f7fa" stroke="${GHOST}" stroke-width="1.3" stroke-dasharray="7 5"/>` +
    `<text x="${f(lx)}" y="${f(ly)}" text-anchor="middle" font-size="15" fill="#6b7890">${esc2(label)}</text>`
  );
}
function axis(x1: number, x2: number, cy: number): string {
  return `<line x1="${x1}" y1="${cy}" x2="${x2}" y2="${cy}" stroke="${INK}" stroke-width="0.8" stroke-dasharray="16 5 3 5" opacity="0.45"/>`;
}
function flangePlate(x: number, cy: number, face: "left" | "right"): string {
  // The plate is 12 wide; its mating face is the side named.
  const px = face === "left" ? x : x - 12;
  const pilot = face === "left" ? x - 5 : x;
  return (
    `<rect x="${f(pilot)}" y="${cy - 22}" width="5" height="44" fill="${STEEL2}" stroke="${INK}" stroke-width="1.3"/>` +
    `<rect x="${f(px)}" y="${cy - 52}" width="12" height="104" rx="2" fill="${STEEL}" stroke="${INK}" stroke-width="1.6"/>` +
    `<g stroke="${INK}" stroke-width="1"><line x1="${f(px)}" y1="${cy - 40}" x2="${f(px + 12)}" y2="${cy - 40}"/><line x1="${f(px)}" y1="${cy - 32}" x2="${f(px + 12)}" y2="${cy - 32}"/>` +
    `<line x1="${f(px)}" y1="${cy + 32}" x2="${f(px + 12)}" y2="${cy + 32}"/><line x1="${f(px)}" y1="${cy + 40}" x2="${f(px + 12)}" y2="${cy + 40}"/></g>`
  );
}
function face(x: number, cy: number): string {
  return `<line x1="${f(x)}" y1="${cy - 66}" x2="${f(x)}" y2="${cy + 66}" stroke="${RED}" stroke-width="1.8"/>`;
}

function onePieceSlip(v: DiagramValues): Diagram {
  const cy = 190;
  const r = 30;
  const body =
    ghost(`M16,${cy - 62} L120,${cy - 62} L150,${cy - 34} L150,${cy + 34} L120,${cy + 62} L16,${cy + 62} Z`, "Transmission", 70, cy - 74) +
    ghost(`M862,${cy - 34} L900,${cy - 70} L984,${cy - 70} L984,${cy + 70} L900,${cy + 70} L862,${cy + 34} Z`, "Axle", 934, cy - 82) +
    axis(20, 980, cy) +
    // slip yoke barrel, pushed home into the transmission
    `<rect x="96" y="${cy - 18}" width="104" height="36" fill="${STEEL}" stroke="${INK}" stroke-width="1.6"/>` +
    `<g stroke="${INK}" stroke-width="0.9" opacity="0.6"><line x1="100" y1="${cy - 9}" x2="146" y2="${cy - 9}"/><line x1="100" y1="${cy}" x2="146" y2="${cy}"/><line x1="100" y1="${cy + 9}" x2="146" y2="${cy + 9}"/></g>` +
    joint(250, cy, "left") +
    weldNeck(300, cy, r, "right") +
    tube(332, 668, cy, r) +
    weldNeck(700, cy, r, "left") +
    joint(750, cy, "right") +
    `<rect x="800" y="${cy - 18}" width="70" height="36" fill="${STEEL}" stroke="${INK}" stroke-width="1.6"/>` +
    centre(250, cy) +
    centre(750, cy) +
    note(150, cy - 18, 150, cy - 112, "Slip yoke pushed in until it bottoms", "middle") +
    note(250, cy - 15, 330, cy - 84, "Center of the cross", "start") +
    note(672, cy - r - 3, 640, cy - 84, "Weld seam", "end") +
    dimV(540, cy - r, cy + r, 500, "T", val(v, "T")) +
    dimH(328, 672, cy + 78, cy + r + 4, "W", val(v, "W")) +
    dimH(250, 750, cy + 124, cy + 16, "C", val(v, "C"));
  return {
    id: "one_piece_slip",
    title: "Measuring a one-piece shaft with a slip yoke",
    svg: frame(1000, 350, body),
    notes: [
      "Push the slip yoke onto the transmission output until it bottoms out. The length is taken fully collapsed.",
      "C runs from the center of the front u-joint cross to the center of the rear cross, or to the flange face if the axle end is a flange.",
      "W is the tube, weld seam to weld seam. T is the tube outside diameter, taken with a caliper away from the weld and any balance weights.",
      "Never measure to the end of a yoke ear or the lip of a cap. Accuracy needed: within 1/8 inch.",
      "Also record the slip yoke spline: count the splines and caliper the major diameter.",
    ],
  };
}

function onePieceFlange(v: DiagramValues): Diagram {
  const cy = 190;
  const r = 30;
  const body =
    ghost(`M30,${cy - 60} L132,${cy - 60} L132,${cy + 60} L30,${cy + 60} Z`, "Companion flange", 82, cy - 74) +
    ghost(`M868,${cy - 60} L970,${cy - 60} L970,${cy + 60} L868,${cy + 60} Z`, "Companion flange", 918, cy - 74) +
    `<rect x="138" y="${cy - 52}" width="12" height="104" rx="2" fill="#f5f7fa" stroke="${GHOST}" stroke-width="1.3" stroke-dasharray="7 5"/>` +
    `<rect x="850" y="${cy - 52}" width="12" height="104" rx="2" fill="#f5f7fa" stroke="${GHOST}" stroke-width="1.3" stroke-dasharray="7 5"/>` +
    axis(20, 980, cy) +
    flangePlate(150, cy, "left") +
    `<rect x="162" y="${cy - 18}" width="38" height="36" fill="${STEEL}" stroke="${INK}" stroke-width="1.6"/>` +
    joint(250, cy, "left") +
    weldNeck(300, cy, r, "right") +
    tube(332, 668, cy, r) +
    weldNeck(700, cy, r, "left") +
    joint(750, cy, "right") +
    `<rect x="800" y="${cy - 18}" width="38" height="36" fill="${STEEL}" stroke="${INK}" stroke-width="1.6"/>` +
    flangePlate(850, cy, "right") +
    face(150, cy) +
    face(850, cy) +
    note(150, cy - 60, 232, cy - 112, "Flange face that bolts to the mating part", "start") +
    note(672, cy - r - 3, 640, cy - 84, "Weld seam", "end") +
    dimV(540, cy - r, cy + r, 500, "T", val(v, "T")) +
    dimH(328, 672, cy + 78, cy + r + 4, "W", val(v, "W")) +
    dimH(150, 850, cy + 124, cy + 66, "C", val(v, "C"));
  return {
    id: "one_piece_flange",
    title: "Measuring a flange-to-flange shaft",
    svg: frame(1000, 350, body),
    notes: [
      "C runs face to face: from the flange face that bolts to the mating part at one end to the same face at the other.",
      "Measure with the shaft installed, at ride height. There is no slip yoke to take up an error, so the number must be right to the sixteenth.",
      "Record each flange: bolt circle diameter, hole count and size, pilot diameter, and whether the pilot is male or female.",
      "W is the tube, weld seam to weld seam. T is the tube outside diameter.",
    ],
  };
}

function twoPiece(v: DiagramValues): Diagram {
  const cy = 170;
  const r = 28;
  const bx = 452; // centre of the support bearing
  const body =
    ghost(`M10,${cy - 58} L62,${cy - 58} L84,${cy - 32} L84,${cy + 32} L62,${cy + 58} L10,${cy + 58} Z`, "Transmission", 50, cy - 70) +
    ghost(`M922,${cy - 32} L944,${cy - 62} L990,${cy - 62} L990,${cy + 62} L944,${cy + 62} L922,${cy + 32} Z`, "Axle", 962, cy - 74) +
    axis(12, 988, cy) +
    `<rect x="52" y="${cy - 18}" width="48" height="36" fill="${STEEL}" stroke="${INK}" stroke-width="1.6"/>` +
    joint(150, cy, "left") +
    weldNeck(200, cy, r, "right") +
    tube(232, 380, cy, r) +
    // the stub (midship) shaft through the bearing, and the rear shaft's slip joint on its spline
    `<rect x="380" y="${cy - r - 3}" width="8" height="${2 * r + 6}" rx="3" fill="${STEEL2}" stroke="${INK}" stroke-width="1.4"/>` +
    `<path d="M388,${cy - r} L404,${cy - 13} L404,${cy + 13} L388,${cy + r} Z" fill="${STEEL}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>` +
    `<rect x="404" y="${cy - 13}" width="100" height="26" fill="${STEEL}" stroke="${INK}" stroke-width="1.6"/>` +
    `<rect x="${bx - 34}" y="${cy - 62}" width="68" height="9" fill="${STEEL2}" stroke="${INK}" stroke-width="1.4"/>` +
    `<rect x="${bx - 24}" y="${cy - 54}" width="48" height="108" rx="7" fill="${STEEL}" stroke="${INK}" stroke-width="1.6"/>` +
    `<rect x="${bx - 17}" y="${cy - 44}" width="34" height="88" rx="11" fill="#5a6577" stroke="${INK}" stroke-width="1.2"/>` +
    `<rect x="${bx - 10}" y="${cy - 22}" width="20" height="44" fill="#fff" stroke="${INK}" stroke-width="1.2"/>` +
    `<rect x="504" y="${cy - 18}" width="46" height="36" fill="${STEEL}" stroke="${INK}" stroke-width="1.6"/>` +
    `<g stroke="${INK}" stroke-width="0.9" opacity="0.6"><line x1="508" y1="${cy - 9}" x2="544" y2="${cy - 9}"/><line x1="508" y1="${cy}" x2="544" y2="${cy}"/><line x1="508" y1="${cy + 9}" x2="544" y2="${cy + 9}"/></g>` +
    joint(600, cy, "left") +
    weldNeck(650, cy, r, "right") +
    tube(682, 768, cy, r) +
    weldNeck(800, cy, r, "left") +
    joint(850, cy, "right") +
    `<rect x="900" y="${cy - 18}" width="30" height="36" fill="${STEEL}" stroke="${INK}" stroke-width="1.6"/>` +
    centre(150, cy) +
    centre(600, cy) +
    centre(850, cy) +
    `<line x1="${bx}" y1="${cy - 80}" x2="${bx}" y2="${cy + 60}" stroke="${RED}" stroke-width="1.6" stroke-dasharray="5 4"/>` +
    note(bx, cy - 78, bx + 8, cy - 104, "Center of the bearing (middle of the rubber)", "end") +
    note(527, cy - 18, 500, cy - 104, "Paint a stripe across the slip joint first", "start") +
    dimH(228, 384, cy - 68 - 0, cy - r - 4, "W1", val(v, "W1")) +
    dimH(678, 772, cy - 68, cy - r - 4, "W2", val(v, "W2")) +
    dimH(150, 600, cy + 128, cy + 16, "C1", val(v, "C1")) +
    dimH(600, 850, cy + 128, cy + 16, "C2", val(v, "C2")) +
    dimH(150, bx, cy + 172, cy + 60, "B1", val(v, "B1")) +
    dimH(bx, 850, cy + 172, cy + 60, "B2", val(v, "B2")) +
    dimH(150, 850, cy + 216, cy + 16, "A", val(v, "A"));
  return {
    id: "two_piece",
    title: "Measuring a two-piece shaft",
    svg: frame(1000, 420, body),
    notes: [
      "Mark the phase first: a paint stripe across the splined slip joint, so the rear yoke goes back in the same position.",
      "A is the overall length, front reference to rear reference, with the slip joint in its installed position.",
      "B1 is the front reference to the center of the support bearing (the middle of the rubber, not the bracket face). B2 is the bearing center to the rear reference. B1 + B2 must equal A; if it does not, measure again.",
      "C1 is the front shaft, from its front reference to the center of the cross behind the bearing. C2 is the rear shaft, from that same cross to the rear reference.",
      "W1 and W2 are the two tubes, weld seam to weld seam. T is the tube outside diameter.",
      "The bearing position is the critical one: its bracket bolts to a crossmember that cannot move.",
    ],
  };
}

function ujoint(v: DiagramValues): Diagram {
  const cap = num(v, "cap");
  const width = num(v, "width");
  const asked = val(v, "series").replace(/\s/g, "").toUpperCase();
  let ring = val(v, "ring").toLowerCase().startsWith("in") ? "Inside" : val(v, "ring") ? "Outside" : "";
  let match = UJOINT_SERIES.filter((s) => (asked ? s.series.replace(/\s/g, "").includes(asked) : false));
  if (!match.length && cap != null && width != null) {
    match = UJOINT_SERIES.filter((s) => Math.abs(s.cap - cap) <= 0.012 && Math.abs(s.width - width) <= 0.035);
  }
  if (!ring && match.length === 1) ring = match[0].ring;
  const inside = ring === "Inside";

  const cx = 230;
  const cy = 200;
  const half = 150; // half the width across the caps, in drawing units
  const capW = 62; // cap diameter, in drawing units
  const capLen = 56;
  const capRect = (rot: number) =>
    `<g transform="rotate(${rot} ${cx} ${cy})"><rect x="${cx + half - capLen}" y="${cy - capW / 2}" width="${capLen}" height="${capW}" rx="5" fill="${STEEL}" stroke="${INK}" stroke-width="1.6"/>` +
    (inside
      ? `<rect x="${cx + half - capLen - 5}" y="${cy - capW / 2 - 5}" width="5" height="${capW + 10}" fill="${RED}"/>`
      : `<rect x="${cx + half - 13}" y="${cy - capW / 2 - 1}" width="5" height="${capW + 2}" fill="${RED}"/>`) +
    `</g>`;
  const cross =
    `<g stroke="${INK}" stroke-width="1.6" fill="${STEEL2}"><rect x="${cx - half + capLen - 2}" y="${cy - 19}" width="${2 * (half - capLen) + 4}" height="38"/>` +
    `<rect x="${cx - 19}" y="${cy - half + capLen - 2}" width="38" height="${2 * (half - capLen) + 4}"/>` +
    `<rect x="${cx - 40}" y="${cy - 40}" width="80" height="80" rx="12" transform="rotate(45 ${cx} ${cy})"/></g>` +
    `<circle cx="${cx}" cy="${cy}" r="7" fill="#fff" stroke="${INK}" stroke-width="1.4"/>`;

  const wFrom = inside ? cx - half : cx - half + 10.5;
  const wTo = inside ? cx + half : cx + half - 10.5;
  const rows = UJOINT_SERIES.map((s, i) => {
    const y = 96 + i * 30;
    const hit = match.includes(s);
    return (
      (hit ? `<rect x="486" y="${y - 20}" width="496" height="30" fill="#e8effc"/><rect x="486" y="${y - 20}" width="5" height="30" fill="${BLUE}"/>` : "") +
      `<g font-size="17" fill="${INK}" font-weight="${hit ? 700 : 400}"><text x="502" y="${y}">${esc2(s.series)}</text><text x="630" y="${y}" text-anchor="end">${s.cap.toFixed(3)}</text>` +
      `<text x="716" y="${y}" text-anchor="end">${s.width.toFixed(3)}</text><text x="740" y="${y}">${s.ring}</text><text x="822" y="${y}" font-size="15" fill="#4b5870">${esc2(s.use)}</text></g>` +
      `<line x1="486" y1="${y + 10}" x2="982" y2="${y + 10}" stroke="#dfe5ee" stroke-width="1"/>`
    );
  }).join("");
  const verdict =
    cap != null && width != null && !asked
      ? match.length
        ? `Cap ${cap.toFixed(3)} and width ${width.toFixed(3)}: ${match.map((m) => m.series).join(" or ")}`
        : `Cap ${cap.toFixed(3)} and width ${width.toFixed(3)} match no series on the chart. Measure again.`
      : "";

  const body =
    capRect(0) +
    capRect(90) +
    capRect(180) +
    capRect(270) +
    cross +
    dimH(wFrom, wTo, cy + half + 56, cy + capW / 2 + 4, "Width", width != null ? width.toFixed(3) : "") +
    dimV(cx - half - 44, cy - capW / 2, cy + capW / 2, cx - half + 4, "Cap", cap != null ? cap.toFixed(3) : "", cx - half - 44) +
    note(
      inside ? cx + half - capLen - 2 : cx + half - 10,
      cy - capW / 2 - 4,
      cx + 70,
      40,
      inside ? "Inside ring: sits against the inner end of the cap" : "Outside ring groove",
      "middle"
    ) +
    `<g font-size="14" fill="#4b5870"><text x="502" y="58">Series</text><text x="630" y="58" text-anchor="end">Cap dia</text><text x="716" y="58" text-anchor="end">Width</text><text x="740" y="58">Snap ring</text><text x="822" y="58">Typical use</text></g>` +
    `<line x1="486" y1="68" x2="982" y2="68" stroke="${BLUE}" stroke-width="2"/>` +
    rows +
    (verdict ? `<text x="486" y="414" font-size="18" font-weight="700" fill="${match.length ? BLUE : RED}">${esc2(verdict)}</text>` : "");
  // The cap dimension label sits to the left of the drawing; shift everything right to make room.
  const shifted = `<g transform="translate(34,0)">${body}</g>`;
  return {
    id: "ujoint",
    title: "Measuring a u-joint and finding its series",
    svg: frame(1034, 440, shifted),
    notes: [
      "Two numbers identify a u-joint: the bearing cap diameter and the width across the caps.",
      inside
        ? "Inside snap ring joint: the width is the overall length across the two caps, end to end, because the rings sit inside the yoke ear."
        : "Outside snap ring joint: the width is groove to groove. In practice, caliper across the two caps with the rings removed.",
      "Cap diameter: caliper straight across one cap. With the joint still in the yoke, measure the hole in the yoke ear instead; it is the same nominal size.",
      "Always measure both. 1310 and 1330, 1350 and 1410, 1480 and 1550, 7290 and 3R share a cap diameter and differ only in width.",
      "Widths are nominal: a used joint reads a few thousandths under.",
    ],
  };
}

function angles(v: DiagramValues): Diagram {
  const t = num(v, "trans");
  const s = num(v, "shaft");
  const p = num(v, "pinion");
  const have = t != null && s != null && p != null;
  // Without numbers, draw a typical layout: transmission and pinion 3 degrees down, shaft 6.
  const T = have ? (t as number) : 3;
  const S = have ? (s as number) : 5.5;
  const P = have ? (p as number) : 3;
  const front = Math.abs(T - S);
  const rear = Math.abs(S - P);
  const diff = Math.abs(front - rear);
  const k = 3.2; // angles are drawn exaggerated so they can be seen
  const rad = (d: number) => (Math.max(-10, Math.min(10, d)) * k * Math.PI) / 180;
  const len = 440;
  const drop = len * Math.sin(rad(S));
  const fx = 290;
  const fy = 150 + Math.max(0, -drop);
  const rx = fx + len * Math.cos(rad(S));
  const ry = fy + drop;
  const line = (x: number, y: number, a: number, l: number) => [x + l * Math.cos(a), y + l * Math.sin(a)] as const;
  const [tx0, ty0] = line(fx, fy, rad(T) + Math.PI, 260);
  const [tx1, ty1] = line(fx, fy, rad(T), 200);
  const [px0, py0] = line(rx, ry, rad(P) + Math.PI, 200);
  const [px1, py1] = line(rx, ry, rad(P), 230);
  const deg = (a: number) => f((a * 180) / Math.PI);
  /** A housing drawn along its own centerline, with its name above the line and its angle below. */
  const box = (x: number, y: number, a: number, x0: number, w: number, h: number, label: string, angle: string) =>
    `<g transform="translate(${f(x)},${f(y)}) rotate(${deg(a)})"><rect x="${x0}" y="${-h / 2}" width="${w}" height="${h}" rx="6" fill="#f5f7fa" stroke="${GHOST}" stroke-width="1.3"/>` +
    `<text x="${x0 + w / 2}" y="-18" text-anchor="middle" font-size="17" font-weight="600" fill="#4b5870">${label}</text>` +
    (angle ? `<text x="${x0 + w / 2}" y="32" text-anchor="middle" font-size="17" fill="#4b5870">${angle}</text>` : "") +
    `</g>`;
  const arc = (x: number, y: number, a1: number, a2: number, rr: number) => {
    const [x1, y1] = line(x, y, a1, rr);
    const [x2, y2] = line(x, y, a2, rr);
    return `<path d="M${f(x1)},${f(y1)} A${rr} ${rr} 0 0 1 ${f(x2)},${f(y2)}" fill="none" stroke="${BLUE}" stroke-width="2.2"/>`;
  };
  const words = (a: number) =>
    a < 0.5 ? "too close to zero, the needles will not roll" : a < 1 ? "under the 1 degree target" : a <= 3 ? "inside the 1 to 3 degree target" : "over 3 degrees, check it against the RPM limit";
  const verdicts: string[] = [];
  if (have) {
    verdicts.push(`Front joint ${front.toFixed(1)} degrees: ${words(front)}`);
    verdicts.push(`Rear joint ${rear.toFixed(1)} degrees: ${words(rear)}`);
    verdicts.push(
      `Difference ${diff.toFixed(1)} degrees: ${diff <= 0.5 ? "inside the 0.5 degree maximum, the two joints cancel" : diff <= 1 ? "over the 0.5 degree maximum, under the 1 degree absolute limit" : "over the 1 degree absolute limit, expect vibration"}`
    );
  }
  const good = have && front >= 1 && front <= 3 && rear >= 1 && rear <= 3 && diff <= 0.5;
  const down = (n: number) => (n === 0 ? "level" : `${Math.abs(n).toFixed(1)}° ${n > 0 ? "down" : "up"}`);
  // The label for each joint angle sits outside its wedge, on the side away from the shaft.
  const frontSide = T <= S ? -1 : 1;
  const rearSide = P <= S ? 1 : -1;
  const [fl0, fl1] = line(fx, fy, rad(T), 150);
  const [rl0, rl1] = line(rx, ry, rad(P) + Math.PI, 150);
  const [sx, sy] = line(fx, fy, rad(S), len * 0.5);
  const bottom = Math.max(fy, ry, py1, ty0) + 96;
  const body =
    box(fx, fy, rad(T), -260, 190, 108, "Transmission", have ? down(T) : "") +
    box(rx, ry, rad(P), 70, 170, 116, "Axle pinion", have ? down(P) : "") +
    `<line x1="${f(tx0)}" y1="${f(ty0)}" x2="${f(tx1)}" y2="${f(ty1)}" stroke="${INK}" stroke-width="1.1" stroke-dasharray="16 5 3 5"/>` +
    `<line x1="${f(px0)}" y1="${f(py0)}" x2="${f(px1)}" y2="${f(py1)}" stroke="${INK}" stroke-width="1.1" stroke-dasharray="16 5 3 5"/>` +
    `<line x1="${fx}" y1="${f(fy)}" x2="${f(rx)}" y2="${f(ry)}" stroke="${INK}" stroke-width="18" stroke-linecap="round"/>` +
    `<line x1="${fx}" y1="${f(fy)}" x2="${f(rx)}" y2="${f(ry)}" stroke="${TUBE}" stroke-width="14" stroke-linecap="round"/>` +
    arc(fx, fy, Math.min(rad(T), rad(S)), Math.max(rad(T), rad(S)), 130) +
    arc(rx, ry, Math.min(rad(P), rad(S)) + Math.PI, Math.max(rad(P), rad(S)) + Math.PI, 130) +
    centre(fx, fy) +
    centre(rx, ry) +
    `<text x="${f(fl0)}" y="${f(fl1 + (frontSide < 0 ? -16 : 30))}" text-anchor="middle" font-size="20" fill="${BLUE}" font-weight="700">Front ${have ? front.toFixed(1) + "°" : "angle"}</text>` +
    `<text x="${f(rl0)}" y="${f(rl1 + (rearSide > 0 ? 32 : -16))}" text-anchor="middle" font-size="20" fill="${BLUE}" font-weight="700">Rear ${have ? rear.toFixed(1) + "°" : "angle"}</text>` +
    `<text transform="translate(${f(sx)},${f(sy)}) rotate(${deg(rad(S))})" y="5.5" text-anchor="middle" font-size="15" font-weight="600" fill="${INK}">Shaft${have ? " " + down(S) : ""}</text>` +
    (have
      ? `<rect x="24" y="${f(bottom - 20)}" width="6" height="${verdicts.length * 28}" fill="${good ? BLUE : RED}"/>` +
        verdicts.map((line2, i) => `<text x="42" y="${f(bottom + i * 28)}" font-size="18" fill="${INK}">${esc2(line2)}</text>`).join("")
      : `<text x="24" y="${f(bottom)}" font-size="18" fill="${INK}">Target: each joint 1 to 3 degrees, and the two within 0.5 degree of each other.</text>`) +
    `<text x="976" y="28" text-anchor="end" font-size="14" fill="#6b7890">Angles drawn larger than life</text>`;
  const height = Math.round(bottom + (have ? 78 : 26));
  return {
    id: "angles",
    title: "Driveline operating angles",
    svg: frame(1000, height, body),
    notes: [
      "The transmission output centerline and the pinion centerline must be parallel, with the shaft running between them at an angle. The two joint angles are then equal and opposite, and the speed changes cancel.",
      "Each joint: 1 to 3 degrees. Never zero: the needle bearings stop rolling and wear a groove in the trunnion.",
      "Difference between the two joints: 0.5 degree maximum, 1 degree absolute limit.",
      "Angle limits by shaft speed for one joint: 3.25 degrees at 5,000 RPM, 5 degrees at 3,500, 8.7 degrees at 2,000.",
      "Leaf springs: set the pinion 1 to 3 degrees down from parallel at rest, because axle wrap brings it up under power. Link and coil suspensions: 0.5 to 1 degree down.",
    ],
  };
}

function flange(v: DiagramValues): Diagram {
  const holes = Math.max(3, Math.min(12, Math.round(num(v, "holes") ?? 4)));
  const male = !val(v, "pilot_type").toLowerCase().startsWith("f");
  const cx = 260;
  const cy = 250;
  const od = 180;
  const bc = 128;
  const pilot = 76;
  const hr = 15;
  // Start so that two holes sit on a horizontal line when the count is even: the bolt circle is measured across them.
  const start = holes % 2 === 0 ? 0 : -Math.PI / 2;
  const pts = Array.from({ length: holes }, (_, i) => {
    const a = start + (i * 2 * Math.PI) / holes;
    return [cx + bc * Math.cos(a), cy + bc * Math.sin(a)] as const;
  });
  const even = holes % 2 === 0;
  // The hole nearest the upper right carries the pointer.
  const near = [...pts].sort((a, b) => b[0] - b[1] - (a[0] - a[1]))[0];
  const factor = Math.sin(Math.PI / holes);
  const body =
    `<circle cx="${cx}" cy="${cy}" r="${od}" fill="${STEEL}" stroke="${INK}" stroke-width="1.8"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${bc}" fill="none" stroke="${INK}" stroke-width="1" stroke-dasharray="14 5 3 5" opacity="0.6"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${pilot}" fill="${male ? STEEL2 : "#fff"}" stroke="${INK}" stroke-width="1.6"/>` +
    `<circle cx="${cx}" cy="${cy}" r="30" fill="#fff" stroke="${INK}" stroke-width="1.3"/>` +
    pts.map(([x, y]) => `<circle cx="${f(x)}" cy="${f(y)}" r="${hr}" fill="#fff" stroke="${INK}" stroke-width="1.6"/>`).join("") +
    pts.map(([x, y]) => `<g stroke="${RED}" stroke-width="1.3"><line x1="${f(x - 8)}" y1="${f(y)}" x2="${f(x + 8)}" y2="${f(y)}"/><line x1="${f(x)}" y1="${f(y - 8)}" x2="${f(x)}" y2="${f(y + 8)}"/></g>`).join("") +
    (even
      ? dimH(cx - bc, cx + bc, cy + od + 44, cy + 4, "Bolt circle", val(v, "bcd"))
      : `<text x="${cx}" y="${cy + od + 50}" text-anchor="middle" font-size="19" fill="${BLUE}" font-weight="700">Bolt circle${val(v, "bcd") ? "  " + esc(val(v, "bcd")) : ""}</text>`) +
    dimH(cx - pilot, cx + pilot, cy - od - 34, cy - 4, "Pilot", val(v, "pilot")) +
    note(near[0] + 10, near[1] - 10, 470, 96, `${holes} holes${val(v, "hole") ? ", " + val(v, "hole") + " each" : ""}`, "start") +
    // edge view, to show what a male and a female pilot look like
    `<g transform="translate(640,175)"><text x="0" y="-24" font-size="16" fill="${INK}" font-weight="700">${male ? "Male pilot: a raised ring" : "Female pilot: a recess"}</text>` +
    `<rect x="40" y="0" width="26" height="190" rx="2" fill="${STEEL}" stroke="${INK}" stroke-width="1.6"/>` +
    (male
      ? `<rect x="24" y="58" width="16" height="74" fill="${STEEL2}" stroke="${INK}" stroke-width="1.4"/>`
      : `<rect x="40" y="58" width="12" height="74" fill="#fff" stroke="${INK}" stroke-width="1.4"/>`) +
    `<rect x="66" y="64" width="70" height="62" fill="${STEEL}" stroke="${INK}" stroke-width="1.6"/>` +
    `<line x1="40" y1="-8" x2="40" y2="200" stroke="${RED}" stroke-width="1.8"/>` +
    `<text x="40" y="224" text-anchor="middle" font-size="15" fill="${INK}">Flange face</text>` +
    `<text x="150" y="100" font-size="15" fill="#6b7890">to the u-joint</text></g>`;
  return {
    id: "flange",
    title: "Measuring a flange yoke",
    svg: frame(1000, 500, body),
    notes: [
      "Four numbers identify a flange: the bolt circle diameter, the number and size of the holes, the pilot diameter, and whether the pilot is male (a raised ring) or female (a recess).",
      even
        ? "Bolt circle: measure center to center across two opposite holes."
        : `With ${holes} holes no two are opposite. Measure center to center between two neighbouring holes and divide by ${factor.toFixed(4)} (the sine of 180 degrees divided by ${holes}) to get the bolt circle.`,
      "Pilot: caliper the raised ring or the recess that centers the flange.",
      "Then the u-joint series, from the cap diameter and width.",
      "Example from the catalog, part 2-2-479: 1310 series, 4 holes of 0.438 on a 3.750 bolt circle, 2.750 male pilot.",
    ],
  };
}

export function renderDiagram(id: string, values: DiagramValues = {}): Diagram | null {
  switch (id) {
    case "one_piece_slip":
      return onePieceSlip(values);
    case "one_piece_flange":
      return onePieceFlange(values);
    case "two_piece":
      return twoPiece(values);
    case "ujoint":
      return ujoint(values);
    case "angles":
      return angles(values);
    case "flange":
      return flange(values);
    default:
      return null;
  }
}
