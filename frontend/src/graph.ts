import { traceIndex, type Entity } from "./trace";
import { timeline } from "./revisions";
import type { Project, Relationship, Pin } from "./projectTypes";

export const types = {
  "depends-on": {
    label: "Depends on",
    color: "#305e93",
    hint: "The first requirement needs the second one.",
  },
  refines: {
    label: "Refines",
    color: "#7355a4",
    hint: "The first requirement gives more detail about the second one.",
  },
  "conflicts-with": {
    label: "Conflicts with",
    color: "#ae4829",
    hint: "The requirements may contradict each other. This link works both ways.",
  },
} as const;
export type Link = Entity & { content: Relationship };
export function linkState(e: Link) {
  return e.stale
    ? "Stale"
    : e.review === "approved"
      ? "Confirmed"
      : e.review === "rejected"
        ? "Rejected"
        : e.review === "reviewed"
          ? "Reviewed"
          : e.origin === "suggestion"
            ? "Suggested"
            : "Pending";
}
export const drawable = (e: Link) => !e.stale && e.review !== "rejected";
export function graphData(p: Project) {
  const index = traceIndex(p);
  const { heads } = timeline(p.history);
  const nodes = p.identities.map((i) => {
    const h = heads.get(i.uuid)!;
    return { ...i, versionId: h.versionId, r: h.version.requirement };
  });
  const byId = new Map(nodes.map((n) => [n.uuid, n]));
  const links = [...index.entities.values()].filter(
    (e): e is Link =>
      e.content.kind === "relationship" &&
      e.requirements.every((r) => byId.has(r.uuid)),
  );
  const incident = new Map(nodes.map((n) => [n.uuid, [] as Link[]]));
  for (const link of links)
    for (const ref of link.requirements) incident.get(ref.uuid)!.push(link);
  const revisions = new Map<string, string>();
  const counts = new Map<string, number>();
  for (const e of p.history)
    for (const v of e.versions) {
      const n = (counts.get(v.uuid) ?? 0) + 1;
      counts.set(v.uuid, n);
      revisions.set(v.uuid + "/" + e.id, v.displayId + " · v" + n);
    }
  const revision = (pin: Pin) => revisions.get(pin.uuid + "/" + pin.versionId)!;
  return { nodes, byId, links, incident, revision };
}
export type GraphData = ReturnType<typeof graphData>;
export type Vertex = GraphData["nodes"][number];
export const box = { w: 205, h: 128, gap: 64 };
type Point = { x: number; y: number };

// Pack each connected component in breadth-first order. No recursive layout or
// synthetic edges, even for isolated nodes, opposing directions and cycles.
export function arrange(nodes: Vertex[], links: Link[], columns: number) {
  const ids = new Set(nodes.map((n) => n.uuid));
  const edges = links.filter(
    (e) => drawable(e) && e.requirements.every((r) => ids.has(r.uuid)),
  );
  const adjacent = new Map(nodes.map((n) => [n.uuid, new Set<string>()]));
  for (const e of edges) {
    const [a, b] = e.requirements;
    adjacent.get(a.uuid)!.add(b.uuid);
    adjacent.get(b.uuid)!.add(a.uuid);
  }
  const points = new Map<string, Point>();
  const order = new Set<string>();
  for (const n of nodes) {
    if (order.has(n.uuid)) continue;
    const component = new Set([n.uuid]);
    for (const id of component) {
      order.add(id);
      for (const other of adjacent.get(id)!) component.add(other);
    }
  }
  const { w, h, gap } = box;
  const cols = Math.max(1, Math.min(columns, nodes.length));
  for (const id of order) {
    const i = points.size,
      row = Math.floor(i / cols);
    const col = row % 2 ? cols - 1 - (i % cols) : i % cols;
    points.set(id, {
      x: gap / 2 + col * (w + gap),
      y: gap / 2 + row * (h + gap),
    });
  }
  return {
    edges,
    points,
    width: cols * (w + gap),
    height: Math.max(1, Math.ceil(nodes.length / cols)) * (h + gap),
  };
}

// Route long paths through the gutters. Give parallel and reciprocal links
// different ports so each relationship retains its type and direction.
export function connector(a: Point, b: Point, link: Link) {
  const { w, h, gap } = box;
  const type = link.content.relation;
  const offset =
    (type === "depends-on" ? -17 : type === "refines" ? 0 : 17) +
    (link.requirements[0].uuid < link.requirements[1].uuid ? -4 : 4);
  const sign = Math.sign(b.x - a.x) || 1;
  const vertical = Math.sign(b.y - a.y) || 1;
  if (a.y === b.y && Math.abs(a.x - b.x) === w + gap)
    return (
      "M" +
      (a.x + (sign > 0 ? w : 0)) +
      " " +
      (a.y + h / 2 + offset) +
      " H" +
      (b.x + (sign > 0 ? 0 : w))
    );
  if (a.x === b.x && Math.abs(a.y - b.y) === h + gap)
    return (
      "M" +
      (a.x + w / 2 + offset) +
      " " +
      (a.y + (vertical > 0 ? h : 0)) +
      " V" +
      (b.y + (vertical > 0 ? 0 : h))
    );
  const from = a.x + (sign > 0 ? w : 0),
    to = b.x + (sign > 0 ? 0 : w);
  // The outside gutters have only half the space of an internal gap.
  const lane = gap * 0.375 + offset * 0.3;
  const y = a.y + (vertical > 0 ? h + lane : -lane);
  return (
    "M" +
    from +
    " " +
    (a.y + h / 2 + offset) +
    " H" +
    (from + sign * lane) +
    " V" +
    y +
    " H" +
    (to - sign * lane) +
    " V" +
    (b.y + h / 2 + offset) +
    " H" +
    to
  );
}
