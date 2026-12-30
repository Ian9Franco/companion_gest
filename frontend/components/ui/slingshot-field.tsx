"use client"

/* Upstream 21st.dev animation field: imperative refs and DOM loop by design. */
/* eslint-disable react-hooks/refs, react-hooks/immutability */

import { AnimatePresence, motion, PresenceContext, useReducedMotion } from "framer-motion"
import * as React from "react"

/** idle: waiting. pull: the line is drawn back. wrong: it just let go. checking: asking the server. right: account made. */
type Phase = "idle" | "pull" | "wrong" | "checking" | "right"

const defaultCopy = {
  title: "Create your account",
  description: "Enter your email and pick a password.",
  email: "Email",
  currentPassword: "Contraseña actual",
  password: "Password",
  repeatPassword: "Repetir nueva contraseña",
  submit: "Create account",
  checking: "Creating account",
  done: "Account created",
  empty: "{min}+ characters, like 3 words.",
  common: "Common pattern. Length beats symbols.",
  repeat: "Easy to guess. Use different words.",
  short: "Weak. Add {words} more {word}.",
  strong: "Strong. Long beats clever.",
  outCommon: "Thrown out: too common. Try 3 or 4 words.",
  outShort: "Thrown out: too short. Try 3 or 4 words.",
  missing: "Type a password first.",
  currentMissing: "Ingresá tu contraseña actual.",
  repeatMissing: "Repetí la nueva contraseña.",
  repeatMismatch: "Las contraseñas nuevas no coinciden.",
  sameAsCurrent: "La nueva contraseña tiene que ser distinta de la actual.",
  emailWrong: "Check this address",
  failed: "Something went wrong. Try again.",
  show: "Show password",
  hide: "Hide password",
}

export interface SlingshotFieldProps {
  /** Return true when sign-up succeeded. Only strong passwords reach the server call. */
  onCreate?: (account: { email: string; password: string }) => boolean | Promise<boolean>
  /** Change-password flow: current + new. Only strong new passwords reach the server call. */
  onSubmit?: (payload: { currentPassword: string; newPassword: string }) => boolean | Promise<boolean>
  /** Sign-up (default) or inline change-password. */
  variant?: "signup" | "changePassword"
  /** When false, "strong" means length >= minLength only (matches server rules). */
  strictStrength?: boolean
  /** Server or validation error shown under the form. */
  externalError?: string
  /** Hide the title block (useful when embedded in a collapsible panel). */
  hideHeader?: boolean
  /** Called after the account was made and the ring is fully open. */
  onSuccess?: () => void
  /** Called on every frame while the ring opens, with its middle and radius in window pixels and how see-through it is (clear, 0 to 1). Use it to cut the same hole into your own overlay. */
  onOpen?: (ring: { x: number; y: number; radius: number; clear: number }) => void
  /** Small mark beside the title. */
  logo?: React.ReactNode
  /** Email that is filled in at the start. */
  defaultEmail?: string
  /** Characters a password needs. 15 is what NIST asks for when the password is the only factor. */
  minLength?: number
  /** Extra words that make a password weak, such as your product name. */
  blocklist?: string[]
  /** Pull on the flying dots. 1 is normal, 0.3 is the moon. */
  gravity?: number
  /** How much a weak password stretches the line while typing. 1 is normal, 0 keeps it flat. */
  stretch?: number
  /** How wide the dots fan out. 1 is normal, 0 fires them in one column. */
  spread?: number
  /** Seconds the last typed letter can be read before it turns into a dot. 0 never shows it. By default only touch screens show it, like phone keyboards do. */
  peek?: number
  /** Something below the button, such as a link to log in. */
  footer?: React.ReactNode
  /** Replace any of the words. {min} and {words} are filled in. */
  copy?: Partial<typeof defaultCopy>
  /** Makes the card a pane of frosted glass. Use it over a page with color behind it. */
  glass?: boolean
  className?: string
}

const SIZE = 9
const R = SIZE / 2
const PITCH = 14
const PAD = 12
const STEP = 1 / 240
const PULL = 0.52
/** Seconds. The line dips, curls up into a ring, the dots make the check mark in it, and then the ring opens like a window. */
const DIP = 0.1
const CURL = 0.42
const GATHER = 0.3
const OPEN = 1.2
const END = 1.82
const RING = 66
const ease = [0.16, 1, 0.3, 1] as const
const good = "var(--success, color-mix(in oklab, oklch(0.62 0.18 150) 80%, var(--card-foreground)))"
/** Text in a signal color, moved toward the text color so it can be read on a light and on a dark card. */
const ink = (color: string) => `color-mix(in oklab, ${color} 82%, var(--card-foreground))`
const mix = (color: string, percent: number) => `color-mix(in oklab, ${color} ${percent}%, transparent)`

const COMMON = ["password", "passw0rd", "qwerty", "letmein", "welcome", "admin", "iloveyou", "monkey", "dragon", "football", "sunshine", "princess", "abc123", "123456", "111111", "000000"]
const SEASON = /(spring|summer|autumn|fall|winter|jan|feb|march|april|may|june|july|aug|sept|oct|nov|dec)[a-z]*(19|20)\d\d/i

/** True when most of the password is one run (aaaa, 1234, abcd) or one short piece typed again and again. */
const repeats = (text: string) => {
  const n = text.length
  if (n < 4) return false
  for (let size = 1; size <= Math.min(12, n / 2); size++) if ([...text].every((c, i) => i < size || c === text[i - size])) return true
  const step = (i: number) => text.charCodeAt(i) - text.charCodeAt(i - 1)
  let runs = 0
  for (let i = 2; i < n; i++) if (Math.abs(step(i)) <= 1 && step(i) === step(i - 1)) runs++
  return runs > n / 2
}

/** Length first, then a short list of patterns that everyone tries. No rules about symbols. */
export function ratePassword(
  password: string,
  minLength = 15,
  blocklist: string[] = [],
  strictStrength = true
) {
  const lower = password.toLowerCase()
  // A common word or a date is fine inside a long passphrase. It is weak when little else is left.
  const rest = [...COMMON, ...blocklist.map((w) => w.toLowerCase())].reduce((left, w) => (w ? left.split(w).join("") : left), lower.replace(SEASON, ""))
  const repeat = repeats(lower)
  const common =
    strictStrength &&
    (repeat ||
      (rest.length < lower.length && rest.length < minLength * 0.6) ||
      /^[a-z]{2,12}\d{1,4}[^a-z0-9]{0,3}$/i.test(password))
  const score = Math.min(1, password.length / minLength)
  const strong = strictStrength ? !common && password.length >= minLength : password.length >= minLength
  return { score: common ? Math.min(score, 0.3) : score, common, repeat, strong }
}

interface Dot {
  id: number
  /** slot: in its place. pouch: loose on the stretched line. ride: carried up by the line as it becomes a ring. */
  mode: "slot" | "pouch" | "ride"
  slot: number
  x: number
  y: number
  vx: number
  vy: number
  size: number
  el: HTMLSpanElement | null
}

/** A fired dot. It flies over the whole page, so it is placed in the window and not in the card. */
interface Ball {
  el: HTMLSpanElement
  x: number
  y: number
  vx: number
  vy: number
  /** Its size when it was fired, and its size now. It grows as it comes toward you. */
  base: number
  size: number
  hits: number
  fade: number
}

const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v))
const lerp = (a: number, b: number, p: number) => a + (b - a) * p
const smooth = (p: number) => p * p * (3 - 2 * p)

/**
 * A sign-up password field whose bottom edge is the strength meter, and that edge is a rubber band.
 * A weak password stretches it. Try to sign up with one and it is drawn back like a slingshot and fires the dots out.
 * You can also pull the line by hand and aim. With a long password it is tight and green, curls up into a ring. The dots make the check mark in it, and the ring opens to show the page behind.
 */
export function SlingshotField({
  onCreate,
  onSubmit,
  variant = "signup",
  strictStrength: strictStrengthProp,
  externalError,
  hideHeader = false,
  onSuccess,
  onOpen,
  logo,
  defaultEmail = "",
  minLength = 15,
  blocklist = [],
  gravity = 1,
  stretch = 1,
  spread = 1,
  peek: peekProp,
  footer,
  copy,
  glass = false,
  className = "",
}: SlingshotFieldProps) {
  const isChange = variant === "changePassword"
  const strictStrength = strictStrengthProp ?? !isChange
  const text = { ...defaultCopy, ...copy }
  const peek = peekProp ?? (typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches ? 0.6 : 0)
  const reduced = useReducedMotion() ?? false
  const id = React.useId()
  const [phase, setPhase] = React.useState<Phase>("idle")
  const [email, setEmail] = React.useState(defaultEmail)
  const [currentPassword, setCurrentPassword] = React.useState("")
  const [repeatPassword, setRepeatPassword] = React.useState("")
  const [currentBad, setCurrentBad] = React.useState(false)
  const [repeatBad, setRepeatBad] = React.useState(false)
  const [repeatMismatch, setRepeatMismatch] = React.useState(false)
  const [password, setPassword] = React.useState("")
  const [shown, setShown] = React.useState(false)
  const [shownCurrent, setShownCurrent] = React.useState(false)
  const [shownRepeat, setShownRepeat] = React.useState(false)
  const [focused, setFocused] = React.useState(false)
  const [dropped, setDropped] = React.useState<ReturnType<typeof ratePassword> & { length: number }>()
  const [failed, setFailed] = React.useState(false)
  const [emailBad, setEmailBad] = React.useState(false)
  /** The button was pressed with no password. */
  const [missing, setMissing] = React.useState(false)
  const [spacing, setSpacing] = React.useState(0)
  const [caret, setCaret] = React.useState<number | null>(null)
  const [letter, setLetter] = React.useState<number | null>(null)
  const [, redraw] = React.useReducer((n: number) => n + 1, 0)

  const rate = ratePassword(password, minLength, blocklist, strictStrength)

  const card = React.useRef<HTMLFormElement>(null)
  const field = React.useRef<HTMLDivElement>(null)
  const input = React.useRef<HTMLInputElement>(null)
  const mail = React.useRef<HTMLInputElement>(null)
  const currentInput = React.useRef<HTMLInputElement>(null)
  const repeatInput = React.useRef<HTMLInputElement>(null)
  /** Keys typed while the line is drawn back. They go into the field when it is empty again. */
  const early = React.useRef("")
  const button = React.useRef<HTMLButtonElement>(null)
  const line = React.useRef<HTMLSpanElement>(null)
  const fill = React.useRef<SVGPathElement>(null)
  const walls = React.useRef<SVGPathElement>(null)
  const bandPath = React.useRef<SVGPathElement>(null)
  const ring = React.useRef<SVGPathElement>(null)
  const glint = React.useRef<SVGPathElement>(null)
  const tick = React.useRef<SVGPathElement>(null)
  const disc = React.useRef<SVGCircleElement>(null)
  /** The ring while it opens. It grows past the card, so it is drawn over the page. */
  const hoop = React.useRef<HTMLDivElement | null>(null)
  const dots = React.useRef<Dot[]>([])
  const nextId = React.useRef(0)
  const frame = React.useRef(0)
  const alive = React.useRef(true)
  const sky = React.useRef<HTMLDivElement | null>(null)
  const balls = React.useRef<Ball[]>([])
  /**
   * The line. rest: a soft spring. pull: drawn back by the button. drag: drawn back by hand. ring: it just let go. mark: it leaves the field and becomes the ring.
   * vee is 0 for a soft curve and 1 for a tight V, apex is where the V points (0 to 1), open is how far the top edge has slid apart.
   */
  const band = React.useRef({ mode: "rest" as "rest" | "pull" | "drag" | "ring" | "mark", depth: 0, speed: 0, target: 0, vee: 0, apex: 0.5, t: 0, from: 0, max: 60, amp: 0, shot: 9, want: 0 })
  const live = React.useRef({ g: 0, caret, fire: () => {} })
  live.current.g = 2300 * gravity
  live.current.caret = caret

  // Weight is the number of characters. Stiffness grows with the score. A strong line does not stretch.
  band.current.target = rate.strong || reduced ? 0 : Math.min(18, (password.length * 2.9 * stretch) / (1 + 9 * rate.score ** 2))

  React.useLayoutEffect(() => {
    const el = input.current!
    const probe = el.cloneNode() as HTMLInputElement
    probe.removeAttribute("id")
    probe.type = "password"
    probe.style.cssText = "position:absolute;visibility:hidden;width:1px;padding:0;letter-spacing:0"
    el.parentElement!.append(probe)
    const width = (n: number) => ((probe.value = "x".repeat(n)), probe.scrollWidth)
    setSpacing(PITCH - (width(42) - width(2)) / 40)
    probe.remove()
  }, [])

  const measure = () => {
    const c = card.current!
    const b = c.getBoundingClientRect()
    // The card may sit inside something that is zoomed or scaled.
    const scale = b.width / c.offsetWidth || 1
    const rect = (el: Element) => {
      const r = el.getBoundingClientRect()
      const left = (r.left - b.left) / scale - c.clientLeft
      const top = (r.top - b.top) / scale - c.clientTop
      return { left, top, right: left + r.width / scale, bottom: top + r.height / scale }
    }
    return { x: b.left, y: b.top, edge: c.clientLeft, scale, field: rect(field.current!) }
  }
  type Room = ReturnType<typeof measure>

  /** How far the line hangs below its ends at this x. */
  const bendAt = (room: Room, x: number) => {
    const { left, right } = room.field
    const b = band.current
    const u = clamp((x - left) / (right - left))
    const off = 1 - (u < b.apex ? u / b.apex : (1 - u) / (1 - b.apex))
    const tight = Math.sqrt(1.003)
    const vee = (tight - Math.sqrt(off * off + 0.003)) / (tight - Math.sqrt(0.003))
    return b.depth * lerp(4 * u * (1 - u), vee, b.vee)
  }
  /** Is this x in the part of the field where text can be seen? */
  const inside = (room: Room, x: number) => x > room.field.left + PAD - 1 && x < room.field.right - 40
  const slotAt = (room: Room, n: number): [number, number] => {
    const x = room.field.left + PAD + PITCH * (n + 0.5) - (input.current?.scrollLeft ?? 0)
    return [x, (room.field.top + room.field.bottom) / 2 + bendAt(room, x)]
  }
  /** The ring stands in the space above the button. */
  const ringAt = (room: Room) => {
    const space = button.current?.offsetTop ?? room.field.bottom
    return { cx: (room.field.left + room.field.right) / 2, cy: space / 2 + 4, r: Math.min(RING, space * 0.24) }
  }
  /** Where a point of the line is while it curls up. s runs along the line from 0 to 1, lift is how far above the line it lies. */
  const curlAt = (room: Room, s: number, lift = 0) => {
    const { left, right, bottom } = room.field
    const { cx, cy, r } = ringAt(room)
    const t = band.current.t
    const p = reduced ? 1 : clamp((t - DIP) / CURL)
    // It lifts off early and its ends meet at full speed, so the ring closes with a small bump.
    const turn = Math.max(0.0005, p * p * (2.2 - 1.2 * p))
    const rise = reduced ? 1 : clamp((t - DIP) / (CURL + 0.1))
    const back = 1 + 2.4 * (rise - 1) ** 3 + 1.4 * (rise - 1) ** 2
    const since = reduced ? 9 : Math.max(0, t - DIP - CURL)
    const angle = 2 * Math.PI * turn * (s - 0.5)
    const radius = lerp(right - left, 2 * Math.PI * r, turn) / (2 * Math.PI * turn)
    // A closed rubber ring shakes between wide and tall, then rests.
    const shake = since ? 0.1 * Math.exp(-6.5 * since) * Math.sin(since * 27) : 0
    const dip = reduced ? 0 : 7 * Math.sin(Math.PI * clamp(t / DIP)) * 4 * s * (1 - s)
    const low = lerp(bottom, cy + r, back) + dip
    return { x: cx + Math.sin(angle) * (radius - lift) * (1 + shake), y: low - radius + Math.cos(angle) * (radius - lift) * (1 - shake), p }
  }
  /** A point of the check mark. s runs from its short end to its long end. */
  const tickAt = (room: Room, s: number) => {
    const { cx, cy, r } = ringAt(room)
    const [x, y] = s < 0.34 ? [lerp(-0.43, -0.1, s / 0.34), lerp(0.04, 0.35, s / 0.34)] : [lerp(-0.1, 0.45, (s - 0.34) / 0.66), lerp(0.35, -0.31, (s - 0.34) / 0.66)]
    return { x: cx + x * r, y: cy + y * r }
  }
  /** When the dot at this place (0 to 1) leaves the ring for the check mark. */
  const leaves = (place: number) => DIP + CURL * 0.72 + 0.16 * place
  const made = leaves(1) + GATHER

  /** A layer over the whole page, for what leaves the card. */
  const overlay = () => {
    if (!sky.current) {
      sky.current = document.createElement("div")
      sky.current.setAttribute("aria-hidden", "true")
      sky.current.style.cssText = "position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:60"
      document.body.append(sky.current)
    }
    return sky.current
  }
  /** Draws the ring and the check mark, and opens the ring. */
  const mark = (room: Room) => {
    const { t, mode } = band.current
    const on = mode === "mark"
    const { cx, cy, r } = ringAt(room)
    const line = (from: number, to: number, at: (s: number) => { x: number; y: number }, steps = 72) =>
      `M${Array.from({ length: steps + 1 }, (_, i) => at(lerp(from, to, i / steps)))
        .map((o) => `${o.x.toFixed(2)} ${o.y.toFixed(2)}`)
        .join("L")}`
    const closed = reduced ? 1 : clamp((t - DIP - CURL) / 0.12)
    const opening = reduced ? 0 : clamp((t - OPEN) / (END - OPEN))
    const gone = opening > 0
    ring.current?.setAttribute("d", on && !gone ? line(0, 1, (s) => curlAt(room, s)) + (closed ? "Z" : "") : "")
    if (ring.current) ring.current.style.strokeWidth = String(lerp(3.5, 5, reduced ? 1 : clamp((t - DIP) / CURL)))
    // Where the two ends meet, a light runs down both sides of the ring.
    const run = (t - DIP - CURL) / 0.5
    const lit = on && !reduced && run > 0 && run < 1
    if (glint.current) {
      const head = 0.5 * smooth(clamp(run * 1.15))
      const tail = 0.5 * smooth(clamp(run * 1.15 - 0.22))
      glint.current.setAttribute("d", lit ? line(tail, head, (s) => curlAt(room, s), 16) + line(1 - tail, 1 - head, (s) => curlAt(room, s), 16) : "")
      glint.current.style.opacity = String(1 - clamp(run) ** 3)
    }
    disc.current?.setAttribute("cx", String(cx))
    disc.current?.setAttribute("cy", String(cy))
    disc.current?.setAttribute("r", String(r))
    if (disc.current) disc.current.style.opacity = on ? String(closed * (1 - clamp(opening / 0.16))) : "0"
    const done = on && (reduced || t >= made)
    if (tick.current) {
      const pop = clamp((t - made) / 0.22)
      tick.current.setAttribute(
        "d",
        done
          ? `M${[0, 0.34, 1]
              .map((s) => tickAt(room, s))
              .map((o) => `${o.x.toFixed(2)} ${o.y.toFixed(2)}`)
              .join("L")}`
          : "",
      )
      tick.current.style.strokeWidth = String(SIZE + (reduced ? 0 : 3.5 * Math.sin(Math.PI * pop)))
      tick.current.style.opacity = String(1 - clamp(opening / 0.3))
    }
    if (!on || !gone || !card.current) return
    // It pulls in a little, then opens past the corners of the window. The card gets the same hole.
    const over = overlay()
    const air = over.getBoundingClientRect().width / over.offsetWidth || 1
    const x = room.x + (cx + room.edge) * room.scale
    const y = room.y + (cy + room.edge) * room.scale
    const far = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) + 20
    const back = clamp(opening / 0.16)
    const go = clamp((opening - 0.16) / 0.84)
    const eased = go < 0.4 ? 0.5 * (go / 0.4) ** 2.6 : 1 - 0.5 * ((1 - go) / 0.6) ** 2.2
    const near = r * room.scale * (1 - 0.09 * Math.sin((Math.PI / 2) * back))
    const radius = lerp(near, far, go ? eased : 0)
    if (!hoop.current) {
      hoop.current = document.createElement("div")
      hoop.current.style.cssText = `position:absolute;box-sizing:border-box;border-radius:50%;border:solid ${good}`
      over.append(hoop.current)
      const style = getComputedStyle(card.current)
      hoop.current.style.borderColor = getComputedStyle(ring.current!).stroke || style.color
    }
    const wide = lerp(5, 2.5, eased) * room.scale
    const size = 2 * radius + wide
    Object.assign(hoop.current.style, {
      width: `${size / air}px`,
      height: `${size / air}px`,
      left: `${(x - size / 2) / air}px`,
      top: `${(y - size / 2) / air}px`,
      borderWidth: `${wide / air}px`,
      opacity: String(1 - clamp((go - 0.55) / 0.4)),
    })
    const hole = radius / room.scale
    const cutout = `radial-gradient(circle at ${cx + room.edge}px ${cy + room.edge}px, color-mix(in oklab, black ${100 - 100 * back}%, transparent) ${hole - 0.5}px, black ${hole + 0.5}px)`
    Object.assign(card.current.style, { maskImage: cutout, webkitMaskImage: cutout, maskOrigin: "border-box", webkitMaskOrigin: "border-box" })
    onOpen?.({ x, y, radius, clear: back })
  }

  /** Loose dots roll down the stretched line and crowd together in its lowest point. */
  const roll = (room: Room, loose: Dot[]) => {
    const { left, right, bottom } = room.field
    for (const d of loose) {
      d.vy += 3600 * STEP
      d.x = clamp(d.x + d.vx * STEP, left + R + 1, right - R - 1)
      d.y += d.vy * STEP
      const y = bottom + bendAt(room, d.x) - R - 1.5
      if (d.y < y) continue
      const slope = (bendAt(room, d.x + 1) - bendAt(room, d.x - 1)) / 2
      d.y = y
      d.vy = 0
      d.vx = (d.vx + slope * 17000 * STEP) * (1 - 8 * STEP)
    }
    for (let pass = 0; pass < 3; pass++)
      for (let i = 0; i < loose.length; i++)
        for (let j = i + 1; j < loose.length; j++) {
          const a = loose[i]
          const b = loose[j]
          const dx = b.x - a.x
          const dy = b.y - a.y
          const gap = Math.hypot(dx, dy) || 0.01
          if (gap >= SIZE) continue
          const push = (SIZE - gap) / 2 / gap
          a.x -= dx * push
          a.y -= dy * push
          b.x += dx * push
          b.y += dy * push
          const mean = (a.vx + b.vx) / 2
          a.vx = lerp(a.vx, mean, 0.3)
          b.vx = lerp(b.vx, mean, 0.3)
        }
  }

  /** Draws the field: its fill, its walls, its sliding top edge and the line, which is the strength meter. */
  const shape = (room: Room) => {
    const { left: l, right: r, top: t, bottom: b } = room.field
    const k = 8
    const { shot } = band.current
    const open = shot < 0.05 ? smooth(clamp((shot + 0.04) / 0.09)) : 1 - smooth(clamp((shot - 0.34) / 0.22))
    const half = ((r - l) / 2 - k) * (1 - open)
    const curve = Array.from({ length: 49 }, (_, i) => {
      const x = lerp(l, r, i / 48)
      return `${x.toFixed(2)} ${(b + bendAt(room, x)).toFixed(2)}`
    })
    walls.current?.setAttribute("d", `M${l} ${b}V${t + k}Q${l} ${t} ${l + k} ${t}h${half}M${r} ${b}V${t + k}Q${r} ${t} ${r - k} ${t}h${-half}`)
    fill.current?.setAttribute("d", `M${l + k} ${t}H${r - k}Q${r} ${t} ${r} ${t + k}L${[...curve].reverse().join("L")}V${t + k}Q${l} ${t} ${l + k} ${t}Z`)
    const up = band.current.mode === "mark"
    bandPath.current?.setAttribute("d", up ? "" : `M${curve.join("L")}`)
    mark(room)
    // The pouch leans on the button and presses it down a little.
    if (button.current) button.current.style.translate = `0 ${Math.max(0, band.current.depth * band.current.vee - band.current.max + 4).toFixed(2)}px`
  }

  const paint = (room: Room) => {
    shape(room)
    for (const d of dots.current) {
      if (d.mode === "slot") [d.x, d.y] = slotAt(room, d.slot)
      if (!d.el) continue
      d.el.style.visibility = d.mode !== "slot" || inside(room, d.x) ? "visible" : "hidden"
      d.el.style.transform = `translate(${d.x - R}px, ${d.y - R}px) scale(${d.size})`
    }
    if (line.current) {
      const [x, y] = slotAt(room, (live.current.caret ?? 0) - 0.5)
      line.current.style.transform = `translate(${x}px, ${y}px)`
      line.current.style.visibility = inside(room, x) && band.current.mode === "rest" ? "visible" : "hidden"
    }
  }

  /** Fired dots cross the page, bounce off its sides and once off its bottom, then fade. */
  const fly = (dt: number, room: Room) => {
    const { g } = live.current
    const pushing = band.current.mode === "ring" && band.current.t < 0.12
    const wide = sky.current?.offsetWidth ?? 0
    const high = sky.current?.offsetHeight ?? 0
    balls.current = balls.current.filter((o) => {
      o.vy += g * dt
      o.x += o.vx * dt
      o.y += o.vy * dt
      o.size = Math.min(1.9 * o.base, o.size + 1.5 * o.base * dt)
      const r = R * o.size
      if (pushing && !o.hits) {
        // The dots lie on the line and leave it when it slows down.
        const air = room.scale / o.base
        const x = (o.x * air - room.x) / room.scale - room.edge
        o.y = Math.min(o.y, (room.y + (room.field.bottom + bendAt(room, x) + room.edge) * room.scale) / air - r - 1.5 * o.base)
      }
      if (o.x < r) [o.x, o.vx] = [r, Math.abs(o.vx) * 0.6]
      if (o.x > wide - r) [o.x, o.vx] = [wide - r, -Math.abs(o.vx) * 0.6]
      if (o.y > high - r && o.vy > 0) {
        o.y = high - r
        o.vy *= -0.42
        o.hits++
      }
      if (o.hits) o.fade += dt
      o.el.style.transform = `translate(${o.x - R}px, ${o.y - R}px) scale(${o.size})`
      o.el.style.opacity = String(1 - clamp((o.fade - 0.1) / 0.4))
      if (o.fade < 0.5) return true
      o.el.remove()
      return false
    })
  }

  const wake = () => {
    if (frame.current || !alive.current) return
    let last = performance.now()
    let spare = 0
    const run = (now: number) => {
      frame.current = 0
      if (!alive.current || !card.current) return
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      spare += dt
      const room = measure()
      const b = band.current
      const loose = dots.current.filter((d) => d.mode === "pouch")
      while (spare >= STEP) {
        spare -= STEP
        b.t += STEP
        if (b.mode === "rest") {
          b.speed += ((b.target - b.depth) * 420 - b.speed * 15) * STEP
          b.depth += b.speed * STEP
          b.vee *= 1 - 12 * STEP
        } else if (b.mode === "pull") {
          // Drawn back fast, then held for a moment under full load.
          const p = clamp(b.t / (PULL - 0.12))
          b.depth = lerp(b.from, b.max, 1 - (1 - p) ** 3) + (p === 1 ? Math.sin(b.t * 190) * 0.8 : 0)
          b.vee = smooth(p)
        } else if (b.mode === "drag") {
          b.depth += (b.want - b.depth) * Math.min(1, 40 * STEP)
          b.vee += (1 - b.vee) * Math.min(1, 14 * STEP)
        } else if (b.mode === "ring") {
          // Let go. It whips up past flat and hums like a string.
          b.depth = b.amp * Math.exp(-9 * b.t) * Math.cos(b.t * 62)
          b.vee = Math.exp(-14 * b.t)
          if (b.mode === "ring" && b.t > 0.5) Object.assign(b, { mode: "rest", speed: 0 })
        }
        if (loose.length) roll(room, loose)
      }
      b.shot = b.mode === "pull" ? b.t - PULL : b.shot + dt
      const fires = b.mode === "pull" && b.t >= PULL
      if (fires) live.current.fire()
      if (b.mode === "mark") {
        const riders = dots.current.filter((d) => d.mode === "ride")
        riders.forEach((d, i) => {
          // Each dot rides on its own piece of the line, then jumps to its place in the check mark.
          const s = clamp((d.vx - room.field.left) / (room.field.right - room.field.left))
          const place = riders.length > 1 ? i / (riders.length - 1) : 0.5
          const o = curlAt(room, s, lerp((room.field.bottom - room.field.top) / 2, R + 2, clamp(b.t / DIP)))
          const goal = tickAt(room, place)
          const e = smooth(clamp((b.t - leaves(place)) / GATHER))
          d.x = lerp(o.x, goal.x, e)
          d.y = lerp(o.y, goal.y, e)
          d.size = reduced || b.t >= made ? 0 : 1
        })
      }
      // In the frame it lets go the dots still lie on the line.
      fly(fires ? 0 : dt, room)
      paint(room)
      const moving = !(b.mode === "rest" || b.mode === "mark") || Math.abs(b.target - b.depth) > 0.05 || Math.abs(b.speed) > 0.5 || b.vee > 0.01 || b.shot < 0.6
      if (moving || balls.current.length || (b.mode === "mark" && b.t < END + 0.1)) frame.current = requestAnimationFrame(run)
    }
    frame.current = requestAnimationFrame(run)
  }

  // One dot for each character.
  const strong = React.useRef(false)
  React.useLayoutEffect(() => {
    const room = measure()
    const have = dots.current.length
    for (let n = have; n < password.length; n++) {
      const [x, y] = slotAt(room, n)
      dots.current.push({ id: nextId.current++, mode: "slot", slot: n, x, y, vx: 0, vy: 0, size: 1, el: null })
    }
    dots.current = dots.current.filter((d) => d.slot < password.length)
    // Each key presses the line down a little more, then it settles. The key that makes it strong pulls it tight with a twang.
    if (!reduced && password.length > have && !rate.strong) band.current.speed += 60 * stretch
    if (!reduced && rate.strong && !strong.current) pluck(6)
    strong.current = rate.strong
    const typed = password.length - have === 1 && peek > 0
    setLetter(typed ? password.length - 1 : null)
    redraw()
    wake()
    if (!typed) return
    const timer = setTimeout(() => setLetter(null), peek * 1000)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [password])

  React.useEffect(() => {
    const read = () => {
      const el = input.current
      setCaret(el && document.activeElement === el && el.selectionStart === el.selectionEnd ? el.selectionStart : null)
    }
    read()
    const later = () => requestAnimationFrame(read)
    const events = ["selectionchange", "focusin", "focusout", "keyup"]
    events.forEach((e) => document.addEventListener(e, later))
    return () => events.forEach((e) => document.removeEventListener(e, later))
  }, [password, shown])

  React.useLayoutEffect(() => paint(measure()))

  React.useEffect(() => {
    alive.current = true
    const watch = new ResizeObserver(() => {
      if (!card.current) return
      paint(measure())
      wake()
    })
    watch.observe(card.current!)
    return () => {
      alive.current = false
      cancelAnimationFrame(frame.current)
      frame.current = 0
      watch.disconnect()
      sky.current?.remove()
      sky.current = null
      hoop.current = null
      balls.current = []
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const pluck = (amp: number) => Object.assign(band.current, { mode: "ring", t: 0, amp })

  /** Draws the line back, with the dots loose on it. */
  const load = (mode: "pull" | "drag") => {
    const room = measure()
    const b = band.current
    const land = (button.current?.offsetTop ?? room.field.bottom + 56) - room.field.bottom
    Object.assign(b, { mode, t: 0, from: b.depth, max: land + 4, speed: 0, want: b.depth })
    if (mode === "pull") b.apex = 0.5
    for (const d of dots.current) if (inside(room, d.x)) Object.assign(d, { mode: "pouch", vx: 0, vy: 0 })
    wake()
  }

  /** Lets go. The dots leave in one fan, left to right as they lie in the pouch, the middle one highest. */
  const fire = () => {
    const room = measure()
    const b = band.current
    const power = clamp(b.depth / b.max, 0.5, 1)
    const shots = dots.current.filter((d) => d.mode === "pouch").sort((p, q) => p.x - q.x)
    const over = overlay()
    const color = getComputedStyle(card.current!).color
    const middle = (shots.length - 1) / 2
    // High enough to leave the card and stay on the screen.
    const air = over.getBoundingClientRect().width / over.offsetWidth || 1
    const base = room.scale / air
    const rise = clamp(room.y / air + room.field.top * base - 40, 180, 460)
    const speed = Math.sqrt(2 * 2300 * Math.sqrt(gravity) * rise) * power
    const aim = room.field.left + (room.field.right - room.field.left) * b.apex
    shots.forEach((d, i) => {
      const k = middle ? (i - middle) / middle : 0
      const el = document.createElement("span")
      el.style.cssText = `position:absolute;left:0;top:0;width:${SIZE}px;height:${SIZE}px;border-radius:50%;background:${color};box-shadow:0 3px 8px color-mix(in oklab,black 30%,transparent);will-change:transform`
      over.append(el)
      balls.current.push({
        el,
        x: room.x / air + (d.x + room.edge) * base,
        y: room.y / air + (d.y + room.edge) * base,
        vx: (k * 215 + (aim - d.x) * 0.5) * spread + (0.5 - b.apex) * 900,
        vy: -speed * (1 - 0.24 * k * k),
        base,
        size: base,
        hits: 0,
        fade: 0,
      })
    })
    Object.assign(b, { mode: "ring", t: 0, amp: b.depth, shot: 0 })
    setDropped({ ...rate, length: password.length })
    setFailed(false)
    setPassword(early.current)
    early.current = ""
    setPhase("wrong")
    input.current?.focus({ preventScroll: true })
    setTimeout(() => {
      if (alive.current) setPhase((now) => (now === "wrong" ? "idle" : now))
    }, 420)
  }
  live.current.fire = fire

  /** The tight line jumps out of the field with the dots on it and becomes the ring. */
  const rise = () => {
    const room = measure()
    // Characters that had scrolled out of the field stay hidden. vx remembers where each dot got on.
    for (const d of dots.current) if (inside(room, d.x)) Object.assign(d, { mode: "ride", vx: d.x })
    Object.assign(band.current, { mode: "mark", t: 0, depth: 0, speed: 0, vee: 0, shot: reduced ? 9 : -0.04 - DIP / 2 })
    wake()
  }

  const canPull = password.length > 0 && phase === "idle" && !reduced
  const grab = {
    onPointerDown: (e: React.PointerEvent) => {
      if (!canPull) return
      e.preventDefault()
      if (rate.strong) {
        // A strong line does not give. It only hums.
        pluck(5)
        wake()
        return
      }
      e.currentTarget.setPointerCapture(e.pointerId)
      setLetter(null)
      setShown(false)
      load("drag")
      redraw()
    },
    onPointerMove: (e: React.PointerEvent) => {
      const b = band.current
      if (b.mode !== "drag") return
      const r = field.current!.getBoundingClientRect()
      b.apex = clamp((e.clientX - r.left) / r.width, 0.15, 0.85)
      b.want = clamp((e.clientY - r.bottom) * (44 / r.height), 0, b.max)
    },
    onPointerUp: () => release(true),
    onPointerCancel: () => release(false),
  }
  const release = (shoot: boolean) => {
    const b = band.current
    if (b.mode !== "drag") return
    if (shoot && b.depth > b.max * 0.5) {
      fire()
      return
    }
    // Not far enough: everything goes back to its place.
    for (const d of dots.current) d.mode = "slot"
    Object.assign(b, { mode: "rest", speed: 0 })
    redraw()
    wake()
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (phase !== "idle" || band.current.mode === "drag") return
    if (isChange) {
      setCurrentBad(false)
      setRepeatBad(false)
      setRepeatMismatch(false)
      if (!currentPassword) {
        setCurrentBad(true)
        currentInput.current?.focus()
        return
      }
      if (!password) {
        setMissing(true)
        input.current?.focus()
        if (reduced) return
        pluck(6)
        wake()
        return
      }
      if (password.length < minLength) {
        setFailed(false)
        if (reduced) {
          setDropped({ ...rate, length: password.length })
          return
        }
        setPhase("pull")
        load("pull")
        return
      }
      if (currentPassword && password === currentPassword) {
        setFailed(true)
        return
      }
      if (!repeatPassword) {
        setRepeatBad(true)
        repeatInput.current?.focus()
        return
      }
      if (repeatPassword !== password) {
        setRepeatMismatch(true)
        repeatInput.current?.focus()
        return
      }
    } else if (!email.trim() || !mail.current?.validity.valid) {
      setEmailBad(true)
      mail.current?.focus()
      return
    }
    if (!password) {
      setMissing(true)
      input.current?.focus()
      if (reduced) return
      pluck(6)
      wake()
      return
    }
    const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
    setLetter(null)
    setShown(false)
    if (!rate.strong) {
      setFailed(false)
      if (reduced) {
        setDropped({ ...rate, length: password.length })
        setPassword("")
        input.current?.focus({ preventScroll: true })
        return
      }
      setPhase("pull")
      load("pull")
      return
    }
    setPhase("checking")
    const answer = Promise.resolve()
      .then(() => {
        if (isChange) {
          if (!onSubmit) return false
          return onSubmit({ currentPassword, newPassword: password })
        }
        if (!onCreate) return false
        return onCreate({ email, password })
      })
      .catch(() => false)
    const [ok] = await Promise.all([answer, wait(380)])
    if (!alive.current) return
    if (ok) {
      setPhase("right")
      rise()
      await wait(reduced ? 700 : END * 1000)
      if (alive.current) {
        setCurrentPassword("")
        setRepeatPassword("")
        setPassword("")
        onSuccess?.()
      }
      return
    }
    setFailed(true)
    setPhase("idle")
  }

  const words = (n: number) => Math.max(1, Math.ceil((minLength - n) / 5))
  const hint = (() => {
    const fill = (s: string, n: number) =>
      s
        .replace("{min}", String(minLength))
        .replace("{words}", String(words(n)))
        .replace("{word}", words(n) === 1 ? "palabra" : "palabras")
    if (externalError) return { tone: "bad", say: externalError }
    if (failed && isChange && currentPassword && password === currentPassword)
      return { tone: "bad", say: text.sameAsCurrent }
    if (failed) return { tone: "bad", say: text.failed }
    if (!password && dropped) return { tone: "bad", say: dropped.common ? text.outCommon : text.outShort }
    if (missing && !password) return { tone: "bad", say: text.missing }
    if (!password) return { tone: "calm", say: fill(text.empty, 0) }
    if (rate.strong) return { tone: "good", say: text.strong }
    if (rate.common) return { tone: "bad", say: rate.repeat ? text.repeat : text.common }
    return { tone: "calm", say: fill(text.short, password.length) }
  })()

  const busy = phase === "checking" || phase === "right"
  const held = phase === "pull" || band.current.mode === "drag"
  const bad = held || phase === "wrong"
  const stroke = bad
    ? "var(--destructive)"
    : !password || phase === "right"
      ? mix("var(--card-foreground)", 42)
      : rate.strong
        ? good
        : `color-mix(in oklab, var(--destructive) ${Math.round((1 - rate.score) * 100)}%, var(--muted-foreground))`
  const thick = bad ? 2.25 : !password || phase === "right" ? 1.5 : rate.strong ? 3.5 : 1.75 + 1.5 * rate.score
  const box =
    "h-11 w-full rounded-lg border bg-background/50 text-base shadow-xs outline-none transition-[border-color,box-shadow,opacity] duration-300 selection:bg-ring/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 sm:text-sm"
  const press =
    "relative inline-flex h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium whitespace-nowrap outline-none transition-[background-color,border-color,scale] duration-200 focus-visible:ring-3 focus-visible:ring-ring/75 active:scale-[0.985]"
  const edge = "inset-shadow-[0_1px_0_color-mix(in_oklab,var(--card-foreground)_9%,transparent)]"
  const glassShadow = "shadow-[inset_0_1px_0_0_color-mix(in_oklab,var(--card-foreground)_20%,transparent),0_2px_6px_0_rgb(0_0_0/0.18),0_36px_80px_-28px_rgb(0_0_0/0.55)]"
  const aside = `transition-opacity duration-300 ${phase === "right" ? "opacity-0 motion-reduce:transition-none" : ""}`
  const soft = glass ? "text-card-foreground/80" : "text-muted-foreground"

  return (
    // Outer AnimatePresence settings, such as initial={false}, must not stop the caret and the dots.
    <PresenceContext.Provider value={null}>
      <form
        ref={card}
        noValidate
        data-phase={phase}
        data-line={held ? "pulled" : rate.strong ? "strong" : password ? "weak" : "empty"}
        onSubmit={submit}
        onKeyDown={(e) => {
          if (phase === "pull" && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) early.current += e.key
        }}
        aria-labelledby={`${id}-title`}
        style={
          glass
            ? {
                // A light card needs to be less see-through than a dark one to keep its text readable.
                backgroundColor: "oklch(from var(--card) l c h / calc(0.49 + 0.36 * l))",
                backgroundImage: `linear-gradient(140deg, ${mix("var(--card-foreground)", 11)} 0%, transparent 34%, transparent 72%, ${mix("var(--card-foreground)", 4)} 100%)`,
                backdropFilter: "blur(28px) saturate(1.6)",
                WebkitBackdropFilter: "blur(28px) saturate(1.6)",
                borderColor: mix("var(--card-foreground)", 16),
              }
            : undefined
        }
        className={`relative w-full max-w-full rounded-2xl border border-border bg-card bg-linear-to-b from-card to-[color-mix(in_oklab,var(--card),var(--background)_45%)] p-4 sm:p-5 text-card-foreground ${phase === "right" ? "shadow-none" : glass ? glassShadow : isChange ? `shadow-sm ${edge}` : `shadow-2xl ${edge}`} transition-shadow duration-500 ${className}`}
      >
        {/* The password field is drawn here, so its bottom edge can stretch and its top edge can open. */}
        <svg aria-hidden="true" className={`pointer-events-none absolute inset-0 h-full w-full overflow-visible ${aside}`}>
          <path ref={fill} className="fill-background/50" />
          <path ref={walls} fill="none" strokeWidth={focused ? 1.25 : 1} style={{ stroke: focused ? "var(--ring)" : "var(--input)", transition: "stroke 0.2s" }} />
          <path ref={bandPath} fill="none" style={{ stroke, strokeWidth: thick, transition: phase === "right" ? "none" : "stroke 0.3s, stroke-width 0.3s" }} />
        </svg>

        {!hideHeader && (
          <div className={`relative flex items-center gap-3.5 ${aside}`}>
            {logo}
            <div className="min-w-0">
              <h2 id={`${id}-title`} className="text-lg leading-tight font-semibold tracking-tight text-balance">
                {text.title}
              </h2>
              <p className={`mt-1 text-sm leading-snug ${soft}`}>{text.description}</p>
            </div>
          </div>
        )}
        {hideHeader && (
          <h2 id={`${id}-title`} className="sr-only">
            {text.title}
          </h2>
        )}

        {isChange && (
          <>
            <div className={`relative ${hideHeader ? "mt-0" : "mt-6"} flex items-baseline justify-between gap-3 text-sm ${aside}`}>
              <label htmlFor={`${id}-current`} className="font-medium">
                {text.currentPassword}
              </label>
              <span id={`${id}-current-hint`} aria-live="polite" style={{ color: ink("var(--destructive)") }}>
                {currentBad && text.currentMissing}
              </span>
            </div>
            <div className={`relative mt-2 ${aside}`}>
              <input
                ref={currentInput}
                id={`${id}-current`}
                type={shownCurrent ? "text" : "password"}
                autoComplete="current-password"
                tabIndex={phase === "right" ? -1 : undefined}
                aria-invalid={currentBad}
                aria-describedby={`${id}-current-hint`}
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value)
                  setCurrentBad(false)
                  setFailed(false)
                }}
                className={`px-3 pr-10 ${currentBad ? "border-destructive" : "border-input"} ${box} ${phase === "right" ? "opacity-0" : ""}`}
              />
              <button
                type="button"
                aria-label={shownCurrent ? text.hide : text.show}
                aria-pressed={shownCurrent}
                onClick={() => setShownCurrent((s) => !s)}
                className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/75"
              >
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
                  <circle cx="12" cy="12" r="2.75" />
                  {!shownCurrent && <path d="M4 20L20 4" />}
                </svg>
              </button>
            </div>
          </>
        )}

        {!isChange && (
          <>
            <div className={`relative mt-6 flex items-baseline justify-between gap-3 text-sm ${aside}`}>
              <label htmlFor={`${id}-email`} className="font-medium">
                {text.email}
              </label>
              <span id={`${id}-email-hint`} aria-live="polite" style={{ color: ink("var(--destructive)") }}>
                {emailBad && text.emailWrong}
              </span>
            </div>
            <input
              ref={mail}
              id={`${id}-email`}
              type="email"
              required
              tabIndex={phase === "right" ? -1 : undefined}
              aria-invalid={emailBad}
              aria-describedby={`${id}-email-hint`}
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setEmailBad(false)
              }}
              className={`relative mt-2 px-3 ${emailBad ? "border-destructive" : "border-input"} ${box} ${phase === "right" ? "opacity-0" : ""}`}
            />
          </>
        )}

        <label htmlFor={`${id}-password`} className={`relative mt-4 block text-sm font-medium ${aside}`}>
          {isChange ? "Nueva contraseña" : text.password}
        </label>
        <div ref={field} className={`relative mt-2 rounded-t-lg ${aside}`}>
          <input
            ref={input}
            id={`${id}-password`}
            type={shown ? "text" : "password"}
            autoComplete="new-password"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={hint.tone === "bad"}
            aria-describedby={`${id}-hint`}
            readOnly={busy || held}
            value={password}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => {
              setPassword(e.target.value)
              setDropped(undefined)
              setFailed(false)
              setMissing(false)
            }}
            onScroll={() => paint(measure())}
            className={`block h-11 w-full rounded-t-lg bg-transparent pr-10 text-base outline-none selection:bg-ring/40 sm:text-sm ${bad ? "" : "focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:[clip-path:inset(-4px_-4px_0_-4px)]"} ${shown ? "" : "text-transparent caret-transparent selection:text-transparent"}`}
            style={{ paddingLeft: PAD - 1, letterSpacing: shown ? undefined : spacing }}
          />
          <button
            type="button"
            aria-label={shown ? text.hide : text.show}
            aria-pressed={shown}
            onClick={() => setShown((s) => !s)}
            className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/75"
          >
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
              <circle cx="12" cy="12" r="2.75" />
              {!shown && <path d="M4 20L20 4" />}
            </svg>
          </button>
          {/* Pull the line down by hand to aim and fire. The button does the same for the keyboard. */}
          <span data-grab aria-hidden="true" {...grab} className={`absolute inset-x-0 -bottom-6 z-10 h-6 ${canPull ? "cursor-grab touch-none active:cursor-grabbing" : "pointer-events-none"}`} />
        </div>
        <p
          id={`${id}-hint`}
          aria-live="polite"
          className={`relative mt-6 min-h-10 text-sm leading-5 transition-[color,opacity] min-[360px]:min-h-5 ${bad ? "opacity-0 duration-75" : phase === "right" ? "opacity-0 duration-300" : "opacity-100 duration-300"}`}
          style={{ color: hint.tone === "bad" ? ink("var(--destructive)") : hint.tone === "good" ? ink(good) : glass ? mix("var(--card-foreground)", 80) : "var(--muted-foreground)" }}
        >
          {hint.say}
        </p>

        {isChange && (
          <>
            <div className={`relative mt-4 flex items-baseline justify-between gap-3 text-sm ${aside}`}>
              <label htmlFor={`${id}-repeat`} className="font-medium">
                {text.repeatPassword}
              </label>
              <span id={`${id}-repeat-hint`} aria-live="polite" style={{ color: ink("var(--destructive)") }}>
                {repeatBad && text.repeatMissing}
                {repeatMismatch && text.repeatMismatch}
              </span>
            </div>
            <div className={`relative mt-2 ${aside}`}>
              <input
                ref={repeatInput}
                id={`${id}-repeat`}
                type={shownRepeat ? "text" : "password"}
                autoComplete="new-password"
                tabIndex={phase === "right" ? -1 : undefined}
                aria-invalid={repeatBad || repeatMismatch}
                aria-describedby={`${id}-repeat-hint`}
                value={repeatPassword}
                onChange={(e) => {
                  setRepeatPassword(e.target.value)
                  setRepeatBad(false)
                  setRepeatMismatch(false)
                }}
                className={`px-3 pr-10 ${repeatBad || repeatMismatch ? "border-destructive" : "border-input"} ${box} ${phase === "right" ? "opacity-0" : ""}`}
              />
              <button
                type="button"
                aria-label={shownRepeat ? text.hide : text.show}
                aria-pressed={shownRepeat}
                onClick={() => setShownRepeat((s) => !s)}
                className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/75"
              >
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
                  <circle cx="12" cy="12" r="2.75" />
                  {!shownRepeat && <path d="M4 20L20 4" />}
                </svg>
              </button>
            </div>
          </>
        )}

        <button ref={button} type="submit" aria-disabled={busy} className={`mt-3 w-full overflow-hidden bg-primary text-primary-foreground shadow-md hover:bg-primary/95 ${press}`}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={busy ? phase : "idle"}
              className="inline-flex items-center gap-2"
              initial={{ opacity: 0, y: reduced ? 0 : 12, filter: reduced ? "none" : "blur(3px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: reduced ? 0 : -12, filter: reduced ? "none" : "blur(3px)" }}
              transition={{ duration: 0.3, ease }}
            >
              {phase === "checking" && (
                <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="8" cy="8" r="6.5" opacity="0.25" />
                  <motion.path
                    d="M14.5 8A6.5 6.5 0 0 0 8 1.5"
                    strokeLinecap="round"
                    style={{ transformBox: "view-box", transformOrigin: "50% 50%" }}
                    animate={{ rotate: 360 }}
                    transition={{ duration: 0.7, repeat: Infinity, ease: "linear" }}
                  />
                </svg>
              )}
              {phase === "checking" ? text.checking : phase === "right" ? text.done : text.submit}
            </motion.span>
          </AnimatePresence>
        </button>

        {footer && <div className={`relative mt-5 text-center text-sm ${soft} ${aside}`}>{footer}</div>}

        <p role="status" className="sr-only">
          {phase === "right" ? text.done : ""}
        </p>
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
          <circle ref={disc} style={{ fill: mix(good, 13), opacity: 0 }} />
          <path ref={ring} fill="none" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: good }} />
          <path ref={glint} fill="none" strokeLinecap="round" strokeWidth="5" className="stroke-card-foreground" />
          <path ref={tick} fill="none" strokeLinecap="round" strokeLinejoin="round" className="stroke-card-foreground" />
        </svg>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 forced-colors:hidden">
          {dots.current.map((d) => {
            const readable = letter !== null && d.mode === "slot" && d.slot === letter
            return (
              <span
                key={d.id}
                ref={(el) => {
                  d.el = el
                }}
                className="absolute top-0 left-0 grid place-items-center text-base leading-none will-change-transform sm:text-sm"
                style={{ width: SIZE, height: SIZE }}
              >
                <motion.span
                  className="absolute inset-0 rounded-full bg-card-foreground"
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: readable ? 0 : 1, opacity: readable || shown ? 0 : 1 }}
                  transition={{ duration: reduced || shown ? 0 : 0.25, ease }}
                />
                <AnimatePresence>
                  {readable && !shown && (
                    <motion.span className="absolute -translate-y-px scale-90 leading-none" initial={false} exit={{ opacity: 0 }} transition={{ duration: 0.06 }}>
                      {password[d.slot]}
                    </motion.span>
                  )}
                </AnimatePresence>
              </span>
            )
          })}
          {caret !== null && !busy && !shown && (
            <span ref={line} className="absolute top-0 left-0">
              <motion.span
                key={`${caret}-${password.length}`}
                className="absolute -top-2 left-0 h-4 w-px bg-card-foreground"
                animate={reduced ? undefined : { opacity: [1, 1, 0, 0] }}
                transition={{ duration: 1.06, times: [0, 0.5, 0.5, 1], repeat: Infinity, ease: "linear" }}
              />
            </span>
          )}
        </div>
      </form>
    </PresenceContext.Provider>
  )
}

export default SlingshotField
