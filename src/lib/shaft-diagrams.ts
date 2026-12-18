/**
 * The driveline angle drawing: the one thing the store's own drawings do not
 * cover. It works the two joint angles out from the three readings and judges
 * them by the shop's angle guide. Every other drawing comes from the store
 * (store-diagrams.ts).
 *
 * No imports: this file runs in the browser and on the server.
 */

export type DiagramId = "angles";

export type DiagramValues = Record<string, string | number | undefined>;

export type Diagram = { id: DiagramId; title: string; svg: string; notes: string[] };

export const DIAGRAMS: Array<{ id: DiagramId; title: string; when: string; values: string }> = [
  {
    id: "angles",
    title: "Driveline operating angles",
    when: "Vibration, pinion angle, lift or lowering, checking that the two joint angles cancel.",
    values: "trans, shaft, pinion: degrees each slopes down toward the rear (negative when it slopes up)",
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

export function renderDiagram(id: string, values: DiagramValues = {}): Diagram | null {
  return id === "angles" ? angles(values) : null;
}
