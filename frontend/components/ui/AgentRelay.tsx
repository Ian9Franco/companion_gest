"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ShieldCheck } from "lucide-react";
import "./AgentRelay.css";

const SEGMENTS = [0.36, 0.22, 0.11, 0.04];

export interface RelayAgent {
  id: string;
  name: string;
  /** Descripción específica — solo se renderiza cuando el nodo está activo o recién completado. */
  task?: string;
  color?: string;
  icon?: ReactNode;
  disabled?: boolean;
  /** Cantidad de procesos simultáneos en este nodo. */
  count?: number;
}

export interface AgentRelayProps {
  agents?: RelayAgent[];
  value?: string;
  /** Soporte multi-proceso: lista de IDs activos en paralelo. */
  activeIds?: string[];
  /** Nodos que acaban de completar (se muestran atenuados durante el linger). */
  recentIds?: string[];
  /** Muestra un paso previo encadenado (ej. Auth / Sesión) al estilo flujo n8n. */
  upstream?: {
    label: string;
    detail?: string | null;
    active?: boolean;
    done?: boolean;
    color?: string;
  } | null;
  defaultValue?: string;
  onChange?: (id: string) => void;
  label?: string;
  width?: number;
  spacing?: number;
  duration?: number;
  showTasks?: boolean;
  colored?: boolean;
  disabled?: boolean;
  /** Incrementar esta clave vuelve a disparar el pulso aunque el nodo seleccionado sea el mismo. */
  pulseKey?: number;
  className?: string;
}

const DEFAULT_TEAM: RelayAgent[] = [
  { id: "scout", name: "Scout", task: "Research", color: "#46bfa6" },
  { id: "studio", name: "Studio", task: "Design", color: "#a689ff" },
  { id: "forge", name: "Forge", task: "Engineering", color: "#fc995c" },
];

function Mark({ index }: { index: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18" aria-hidden="true">
      {index % 3 === 0 ? (
        <>
          {Array.from({ length: 10 }, (_, i) => (
            <rect
              key={i}
              x="10.65"
              y="1"
              width="2.7"
              height="7.9"
              rx="1.35"
              transform={`rotate(${i * 36} 12 12)`}
            />
          ))}
        </>
      ) : index % 3 === 1 ? (
        <path d="M12 12A10 10 0 0 1 2 2h10zm0 0a10 10 0 0 1 10-10v10zm0 0a10 10 0 0 1 10 10H12zm0 0A10 10 0 0 1 2 22V12z" />
      ) : (
        <path d="m1 18 7-13h4l-7 13zm6 0 7-13h4l-7 13zm6 0 5.2-9.6L23 18z" />
      )}
    </svg>
  );
}

export function AgentRelay({
  agents = DEFAULT_TEAM,
  value,
  activeIds,
  recentIds = [],
  upstream = null,
  defaultValue,
  onChange,
  label = "App",
  width = 392,
  spacing = 7,
  duration = 700,
  showTasks = true,
  colored = true,
  disabled = false,
  pulseKey = 0,
  className = "",
}: AgentRelayProps) {
  const [local, setLocal] = useState(defaultValue ?? agents.find((a) => !a.disabled)?.id);
  const available = agents.filter((a) => !a.disabled);

  const effectiveActiveIds = useMemo(() => {
    if (activeIds && activeIds.length > 0) return activeIds;
    const single = value ?? local;
    return single ? [single] : [];
  }, [activeIds, value, local]);

  const activeSet = useMemo(() => new Set(effectiveActiveIds), [effectiveActiveIds]);
  const recentSet = useMemo(
    () => new Set(recentIds.filter((id) => !activeSet.has(id))),
    [recentIds, activeSet],
  );

  const primaryId = effectiveActiveIds[effectiveActiveIds.length - 1] ?? value ?? local;
  const selected = agents.find((a) => a.id === primaryId) ?? available[0];

  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const pulseGroupsRef = useRef<Map<string, SVGGElement>>(new Map());
  const upstreamPulseRef = useRef<SVGGElement>(null);
  const hubRef = useRef<SVGSVGElement>(null);
  const targetRefs = useRef<Map<string, HTMLSpanElement>>(new Map());
  const speed = useRef(duration);

  useEffect(() => {
    speed.current = duration;
  }, [duration]);

  const activeSignature = effectiveActiveIds.join(",");

  useEffect(() => {
    if (
      !hubRef.current ||
      !speed.current ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const ms = Math.max(120, speed.current);
    const animations: Animation[] = [];

    // Pulso en cadena: App -> Auth -> destinos
    const wireDelay = upstream ? Math.round(ms * 0.22) : 0;

    if (upstream && upstreamPulseRef.current) {
      Array.from(upstreamPulseRef.current.children).forEach((path, i) => {
        const len = SEGMENTS[i] ?? 0.1;
        animations.push(
          path.animate(
            [
              { strokeDashoffset: String(0.12 + len), opacity: 0 },
              { strokeDashoffset: String(len - 0.35), opacity: 1, offset: 0.35 },
              { strokeDashoffset: String(len - 1.1), opacity: 0 },
            ],
            { duration: Math.round(ms * 0.56), easing: "cubic-bezier(.32,0,.22,1)" },
          ),
        );
      });
    }

    const idsToPulse = activeSignature ? activeSignature.split(",") : [];
    idsToPulse.forEach((id, branchIndex) => {
      const group = pulseGroupsRef.current.get(id);
      if (group) {
        const stagger = wireDelay + branchIndex * 65;
        Array.from(group.children).forEach((path, i) => {
          const len = SEGMENTS[i] ?? 0.1;
          animations.push(
            path.animate(
              [
                { strokeDashoffset: String(0.08 + len), opacity: 0 },
                { strokeDashoffset: String(len - 0.31), opacity: 1, offset: 0.26 },
                { strokeDashoffset: String(len - 0.94), opacity: 1, offset: 0.72 },
                { strokeDashoffset: String(len - 1.42), opacity: 0 },
              ],
              {
                duration: ms,
                delay: stagger,
                easing: "cubic-bezier(.36,0,.26,1)",
              },
            ),
          );
        });
      }

      const iconEl = targetRefs.current.get(id);
      if (iconEl) {
        animations.push(
          iconEl.animate(
            [
              { transform: "scale(1)" },
              { transform: "scale(0.9)", offset: 0.28 },
              { transform: "scale(1.1)", offset: 0.58 },
              { transform: "scale(1)" },
            ],
            { delay: wireDelay + branchIndex * 65 + ms * 0.45, duration: ms * 0.58 },
          ),
        );
      }
    });

    animations.push(
      hubRef.current.animate(
        [{ transform: "rotate(0deg)" }, { transform: "rotate(90deg)" }],
        {
          duration: ms * 0.84,
          easing: "cubic-bezier(.2,.82,.22,1)",
        },
      ),
    );

    return () => {
      for (const anim of animations) anim.cancel();
    };
  }, [activeSignature, pulseKey, upstream]);

  if (!agents.length) return null;

  const choose = (agent: RelayAgent) => {
    if (disabled || agent.disabled) return;
    if (value === undefined) setLocal(agent.id);
    onChange?.(agent.id);
  };

  const gap = Math.max(0, spacing);
  const activeHeight = showTasks ? 50 : 40;
  const idleHeight = 35;

  // Altura individual de cada fila: solo expande los nodos activos o recientes con descripción.
  const rowHeights = agents.map((a) => {
    const isLit = activeSet.has(a.id) || recentSet.has(a.id);
    return isLit && showTasks && a.task ? activeHeight : idleHeight;
  });

  const rowCenters: number[] = [];
  let cursorY = 0;
  for (let i = 0; i < agents.length; i++) {
    rowCenters.push(cursorY + rowHeights[i]! / 2);
    cursorY += rowHeights[i]! + (i < agents.length - 1 ? gap : 0);
  }
  const total = Math.max(cursorY, 54);
  const midY = total / 2;

  const wireBoxWidth = upstream ? 78 : 108;
  const wire = (i: number) => {
    const y = rowCenters[i] ?? midY;
    const cp1 = Math.round(wireBoxWidth * 0.56);
    const cp2 = Math.round(wireBoxWidth * 0.42);
    return `M0 ${midY} C${cp1} ${midY} ${cp2} ${y} ${wireBoxWidth} ${y}`;
  };

  const styleFor = (a?: RelayAgent) =>
    ({
      "--ar-tint": colored && a?.color ? a.color : "var(--ar-fg)",
    }) as CSSProperties;

  const upstreamColor = upstream?.color ?? "#f59e0b";

  return (
    <div
      className={`agent-relay ${className}`.trim()}
      style={{ width, gap: 0, ...styleFor(selected) }}
      role="radiogroup"
      aria-label="Flujo de APIs y base de datos"
      aria-disabled={disabled}
    >
      {/* Nodo origen: App */}
      <div className="agent-relay__source">
        <svg
          viewBox="0 0 28 28"
          width="22"
          height="22"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          ref={hubRef}
          aria-hidden="true"
        >
          {[0, 90, 180, 270].map((angle) => (
            <path
              key={angle}
              d="M14 14C14 3 19 1 22 4C26 8 20 14 14 14Z"
              transform={`rotate(${angle} 14 14)`}
            />
          ))}
        </svg>
        {label && <span className="agent-relay__label">{label}</span>}
      </div>

      {/* Paso previo opcional (estilo n8n): App -> Auth / Sesión -> bifurcación */}
      {upstream ? (
        <>
          <svg
            className="agent-relay__upstream-wire"
            viewBox="0 0 32 16"
            preserveAspectRatio="none"
            aria-hidden="true"
            fill="none"
          >
            <path
              d="M0 8 L32 8"
              stroke={upstream.active || upstream.done ? upstreamColor : "currentColor"}
              strokeOpacity={upstream.active ? 0.9 : upstream.done ? 0.55 : 0.2}
              strokeWidth="1.6"
              strokeDasharray={upstream.done && !upstream.active ? undefined : "none"}
              vectorEffect="non-scaling-stroke"
            />
            <g ref={upstreamPulseRef} stroke={upstreamColor} strokeLinecap="round">
              {SEGMENTS.map((len, i) => (
                <path
                  key={len}
                  d="M0 8 L32 8"
                  pathLength={1}
                  stroke={i === 3 ? "white" : upstreamColor}
                  strokeOpacity={i === 3 ? 0.92 : 0.36 + i * 0.22}
                  strokeWidth={3.6 - i * 0.6}
                  strokeDasharray={`${len} 2`}
                  strokeDashoffset="0.5"
                  opacity="0"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </g>
          </svg>

          <div
            className="agent-relay__upstream-node"
            data-active={upstream.active ? "true" : undefined}
            data-done={upstream.done ? "true" : undefined}
            style={{ "--ar-upstream-tint": upstreamColor } as CSSProperties}
            title={upstream.detail ?? upstream.label}
          >
            <ShieldCheck className="size-3.5 shrink-0" aria-hidden />
            <span className="agent-relay__upstream-title">{upstream.label}</span>
            {upstream.active && upstream.detail ? (
              <span className="agent-relay__upstream-detail">{upstream.detail}</span>
            ) : null}
          </div>
        </>
      ) : null}

      {/* Abanico Bezier hacia los destinos */}
      <svg
        className="agent-relay__wires"
        viewBox={`0 0 ${wireBoxWidth} ${total}`}
        style={{ height: total }}
        preserveAspectRatio="none"
        aria-hidden="true"
        fill="none"
      >
        {/* Líneas base inactivas */}
        {agents.map((a, i) => (
          <path
            key={a.id}
            d={wire(i)}
            stroke="currentColor"
            opacity=".14"
            strokeWidth="1.25"
            vectorEffect="non-scaling-stroke"
          />
        ))}

        {/* Líneas recientes (linger suave tras terminar) */}
        {agents.map((a, i) => {
          if (!recentSet.has(a.id)) return null;
          const tint = colored && a.color ? a.color : "var(--ar-fg)";
          return (
            <path
              key={`recent-${a.id}`}
              d={wire(i)}
              stroke={tint}
              opacity=".42"
              strokeWidth="1.4"
              strokeDasharray="3 3"
              vectorEffect="non-scaling-stroke"
            />
          );
        })}

        {/* Líneas activas + pulso luminoso simultáneo */}
        {agents.map((a, i) => {
          if (!activeSet.has(a.id)) return null;
          const pathD = wire(i);
          const tint = colored && a.color ? a.color : "var(--ar-fg)";
          return (
            <g key={`active-${a.id}`} stroke={tint} strokeWidth="1.65" strokeLinecap="round">
              <path d={pathD} opacity=".88" vectorEffect="non-scaling-stroke" />
              <g
                ref={(node) => {
                  if (node) pulseGroupsRef.current.set(a.id, node);
                  else pulseGroupsRef.current.delete(a.id);
                }}
              >
                {SEGMENTS.map((len, sIdx) => (
                  <path
                    key={len}
                    d={pathD}
                    pathLength={1}
                    stroke={sIdx === 3 ? "white" : tint}
                    strokeOpacity={sIdx === 3 ? 0.94 : 0.34 + sIdx * 0.24}
                    strokeWidth={4 - sIdx * 0.62}
                    strokeDasharray={`${len} 2`}
                    strokeDashoffset=".45"
                    opacity="0"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </g>
            </g>
          );
        })}
      </svg>

      {/* Nodos destino */}
      <div className="agent-relay__list" style={{ gap }}>
        {agents.map((a, i) => {
          const active = activeSet.has(a.id);
          const recent = recentSet.has(a.id);
          const showDescription = Boolean(showTasks && a.task && (active || recent));
          return (
            <button
              type="button"
              ref={(node) => {
                refs.current[i] = node;
              }}
              key={a.id}
              role="radio"
              aria-checked={active}
              data-recent={recent ? "true" : undefined}
              tabIndex={active || (selected?.disabled && available[0] === a) ? 0 : -1}
              disabled={disabled || a.disabled}
              className="agent-relay__option"
              style={{ ...styleFor(a), height: rowHeights[i] }}
              onClick={() => choose(a)}
              onKeyDown={(e) => {
                const keys = ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft", "Home", "End"];
                if (!keys.includes(e.key)) return;
                e.preventDefault();
                const delta = keys.indexOf(e.key) < 2 ? 1 : -1;
                const next =
                  e.key === "Home"
                    ? available[0]
                    : e.key === "End"
                      ? available[available.length - 1]
                      : available[
                          (available.indexOf(a) + delta + available.length) % available.length
                        ];
                if (!next) return;
                refs.current[agents.indexOf(next)]?.focus();
                choose(next);
              }}
            >
              <span
                className="agent-relay__mark"
                ref={(node) => {
                  if (node) targetRefs.current.set(a.id, node);
                  else targetRefs.current.delete(a.id);
                }}
                aria-hidden="true"
              >
                {a.icon ?? <Mark index={i} />}
              </span>
              <span className="agent-relay__text">
                <span className="agent-relay__name-row">
                  <span className="truncate">{a.name}</span>
                  {active && (a.count ?? 0) > 1 ? (
                    <span className="agent-relay__count">×{a.count}</span>
                  ) : null}
                </span>
                {showDescription ? (
                  <span className="agent-relay__task">
                    {active ? a.task : `✓ ${a.task}`}
                  </span>
                ) : null}
              </span>
              <span className="agent-relay__indicator" aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default AgentRelay;
