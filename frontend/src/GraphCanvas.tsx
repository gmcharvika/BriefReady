import { useWords } from "./language";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus, Maximize, RotateCcw } from "lucide-react";
import {
  arrange,
  box,
  connector,
  types,
  type Vertex,
  type Link,
} from "./graph";
import type { Code } from "./api";

const tones: Record<Code, string> = {
  F: "#cce994",
  A: "#a5dcd9",
  L: "#f0b6c5",
  LF: "#e4bce8",
  MN: "#bdd3a0",
  O: "#d2c7b3",
  PE: "#ffd294",
  SC: "#b5d6ff",
  SE: "#d1c2fc",
  US: "#a7deda",
  FT: "#ffb7a6",
  PO: "#c5c9ed",
};
export function Category({ node }: { node: Vertex }) {
  return (
    <span
      className="map-category"
      style={{ background: tones[node.r.effective_category] }}
    >
      {node.r.effective_category_name}
    </span>
  );
}
export function GraphCanvas({
  highlight,
  nodes,
  links,
  selected,
  pick,
}: {
  nodes: Vertex[];
  highlight?: { via: Set<string>; paths: Map<string, unknown> };
  links: Link[];
  selected: string;
  pick: (id: string) => void;
}) {
  const words = useWords();
  const viewport = useRef<HTMLDivElement>(null);
  const dragging = useRef<{ id: number; x: number; y: number } | undefined>(
    undefined,
  );
  const [width, measure] = useState(640);
  const [scale, zoom] = useState(1);
  const cols =
    nodes.length > 9
      ? Math.ceil(Math.sqrt(nodes.length))
      : width >= 800
        ? 3
        : width >= 520
          ? 2
          : 1;
  const {
    points,
    edges,
    width: w,
    height: h,
  } = useMemo(() => arrange(nodes, links, cols), [nodes, links, cols]);
  const dense = edges.length > 150;
  const drawing = dense
    ? edges.filter(
        (e) =>
          highlight?.via.has(e.uuid) ||
          e.requirements.some((r) => r.uuid === selected),
      )
    : edges;
  useLayoutEffect(() => {
    const el = viewport.current!;
    const observer = new ResizeObserver(() => measure(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const el = viewport.current;
    const button = el?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (!el || !button) return;
    const r = button.getBoundingClientRect(),
      bounds = el.getBoundingClientRect();
    if (
      r.left < bounds.left ||
      r.right > bounds.right ||
      r.top < bounds.top ||
      r.bottom > bounds.bottom
    ) {
      el.scrollLeft += r.left + r.width / 2 - bounds.left - el.clientWidth / 2;
      el.scrollTop += r.top + r.height / 2 - bounds.top - el.clientHeight / 2;
    }
  }, [selected, cols]);
  function resize(next: number, reset = false) {
    const el = viewport.current!;
    const x = (el.scrollLeft + el.clientWidth / 2) / scale,
      y = (el.scrollTop + el.clientHeight / 2) / scale;
    zoom(next);
    requestAnimationFrame(() => {
      el.scrollLeft = reset ? 0 : x * next - el.clientWidth / 2;
      el.scrollTop = reset ? 0 : y * next - el.clientHeight / 2;
    });
  }
  function fit() {
    const el = viewport.current!;
    resize(
      Math.min(1.5, (el.clientWidth - 4) / w, (el.clientHeight - 4) / h),
      true,
    );
  }
  return (
    <div className="map-frame">
      <div className="map-controls">
        <button
          aria-label="Zoom out"
          disabled={scale <= 0.1}
          onClick={() => resize(Math.max(0.1, scale / 1.25))}
        >
          <Minus />
        </button>
        <output aria-label="Zoom">{Math.round(scale * 100)}%</output>
        <button
          aria-label="Zoom in"
          disabled={scale >= 2}
          onClick={() => resize(Math.min(2, scale * 1.25))}
        >
          <Plus />
        </button>
        <button onClick={fit}>
          <Maximize />
          Fit
        </button>
        <button onClick={() => resize(1, true)}>
          <RotateCcw />
          Reset
        </button>
      </div>
      <div
        className="map-viewport"
        ref={viewport}
        tabIndex={0}
        role="region"
        aria-label={words("Requirement canvas")}
        aria-describedby="map-help"
        onKeyDown={(e) => {
          const el = e.currentTarget;
          if (e.key.startsWith("Arrow")) {
            e.preventDefault();
            el.scrollBy(
              e.key === "ArrowRight" ? 100 : e.key === "ArrowLeft" ? -100 : 0,
              e.key === "ArrowDown" ? 100 : e.key === "ArrowUp" ? -100 : 0,
            );
          }
        }}
        onPointerDown={(e) => {
          if (
            e.button !== 0 ||
            e.pointerType === "touch" ||
            (e.target as HTMLElement).closest("button")
          )
            return;
          const el = e.currentTarget;
          el.setPointerCapture(e.pointerId);
          dragging.current = {
            id: e.pointerId,
            x: e.clientX + el.scrollLeft,
            y: e.clientY + el.scrollTop,
          };
        }}
        onPointerMove={(e) => {
          const d = dragging.current;
          if (d?.id !== e.pointerId) return;
          e.currentTarget.scrollLeft = d.x - e.clientX;
          e.currentTarget.scrollTop = d.y - e.clientY;
        }}
        onLostPointerCapture={() => (dragging.current = undefined)}
      >
        <div
          className="map-sheet"
          style={{ width: w * scale, height: h * scale }}
        >
          <div
            style={{
              width: w,
              height: h,
              transform: "scale(" + scale + ")",
              transformOrigin: "0 0",
              position: "relative",
            }}
          >
            <svg width={w} height={h} aria-hidden="true" className="map-lines">
              <defs>
                {Object.entries(types).map(([k, t]) => (
                  <marker
                    key={k}
                    id={"end-" + k}
                    markerWidth="6"
                    markerHeight="6"
                    viewBox="0 0 8 8"
                    refX="7"
                    refY="4"
                    orient="auto-start-reverse"
                  >
                    <path d="M0 0 L8 4 L0 8 Z" fill={t.color} />
                  </marker>
                ))}
              </defs>
              {drawing.map((e) => {
                const [a, b] = e.requirements;
                const kind = e.content.relation;
                const marker = "url(#end-" + kind + ")";
                return (
                  <path
                    key={e.uuid}
                    data-relation={kind}
                    data-impact={highlight?.via.has(e.uuid)}
                    opacity={highlight && !highlight.via.has(e.uuid) ? 0.35 : 1}
                    d={connector(points.get(a.uuid)!, points.get(b.uuid)!, e)}
                    stroke={types[kind].color}
                    strokeWidth={
                      highlight?.via.has(e.uuid)
                        ? 5
                        : a.uuid === selected || b.uuid === selected
                          ? 2.7
                          : 2
                    }
                    fill="none"
                    strokeDasharray={
                      e.review === "approved" ? undefined : "6 4"
                    }
                    markerEnd={marker}
                    markerStart={kind === "conflicts-with" ? marker : undefined}
                  />
                );
              })}
            </svg>
            {nodes.map((n) => {
              const p = points.get(n.uuid)!;
              return (
                <button
                  key={n.uuid}
                  aria-pressed={selected === n.uuid}
                  className="map-node"
                  data-impact={highlight?.paths.has(n.uuid)}
                  style={{ width: box.w, height: box.h, left: p.x, top: p.y }}
                  onClick={() => pick(n.uuid)}
                >
                  <span>
                    <b>{n.displayId}</b>
                    <small className={"map-state " + n.review}>
                      {n.review}
                    </small>
                  </span>
                  <span className="map-description">{n.r.text}</span>
                  <Category node={n} />
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div className="map-key">
        {Object.entries(types).map(([k, t]) => (
          <span key={k}>
            <i style={{ background: t.color }} />
            {t.label}
          </span>
        ))}
        <span>Solid · confirmed</span>
        <span>Dashed · unconfirmed</span>
      </div>
      <p id="map-help">
        Drag the background, swipe or use arrow keys to pan. Tab to a card and
        press Enter to inspect it.
      </p>
      {dense && (
        <p>
          Dense project. Lines show highlighted paths and the selected
          requirement’s links. The list includes every visible connection.
        </p>
      )}
    </div>
  );
}
