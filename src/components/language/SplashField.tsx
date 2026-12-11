import { useEffect, useRef, type RefObject } from "react";
import { buildField, RING } from "@/components/home/procreate/ultra-field";
import { basePixelRatio, canvasPixelRatio, FramePacer } from "@/lib/render-quality";
import { echoRing, FIELD_IN_S, fieldStillAt, ringingAt, ringsAt } from "./splash-field";

/**
 * Each mark is one point. The rings' light, the push, the dash length, the turn and the shade are
 * all worked out here on the graphics chip (the home hero's numbers), so a frame costs the main
 * thread a handful of numbers, not a loop over every mark.
 */
const VERTEX = `
attribute vec3 aMark;
uniform vec2 uRes;
uniform vec2 uOrigin;
uniform vec2 uEcho;
uniform vec2 uRingA;
uniform vec2 uRingB;
uniform vec2 uRingE;
uniform float uSize;
uniform float uStep;
uniform float uFade;
uniform vec4 uQuiet;
uniform float uDpr;
uniform float uBoost;
varying float vAlpha;
varying float vAngle;
varying float vThin;

float ringLight(float d, vec2 ring) {
  if (ring.y <= 0.0) return 0.0;
  float x = d - ring.x;
  float edge = max(1.0, 0.006 * uSize) * 6.0;
  float tail = max(1.0, 0.107 * uSize);
  float l = x < 0.0 ? exp(-pow(x / edge, 2.0)) : exp(-pow(x / tail, 2.0));
  return ring.y * l;
}

void main() {
  vec2 p = aMark.xy;
  float k = aMark.z;
  vec2 away = p - uOrigin;
  float d = max(length(away), 0.001);
  float light = min(1.0, ringLight(d, uRingA) + ringLight(d, uRingB));
  vec2 dir = away / d;
  // The echo (from the new language's pill): the stronger light wins and sets the direction.
  vec2 awayE = p - uEcho;
  float dE = max(length(awayE), 0.001);
  float lightE = min(1.0, ringLight(dE, uRingE));
  if (lightE > light) {
    light = lightE;
    dir = awayE / dE;
  }
  p += dir * light * ${RING.push.toFixed(3)} * uStep;

  float len = 1.7 + (5.3 + k * 4.0) * light;
  gl_PointSize = len * uDpr;
  vThin = clamp(1.9 / len, 0.0, 1.0);
  vAngle = atan(dir.y, dir.x);

  vec2 q = (p - uQuiet.xy) / uQuiet.zw;
  float e = dot(q, q);
  float quiet = e >= 1.0 ? 1.0 : 0.35 + 0.65 * e;
  vAlpha = (0.14 + k * 0.1 + (0.56 + k * 0.2) * light) * uFade * quiet * uBoost;

  vec2 clip = p / uRes * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}
`;

const FRAGMENT = `
precision mediump float;
uniform vec3 uColor;
varying float vAlpha;
varying float vAngle;
varying float vThin;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float s = sin(-vAngle);
  float co = cos(-vAngle);
  vec2 q = vec2(co * c.x + s * c.y, -s * c.x + co * c.y);
  float across = smoothstep(vThin * 0.5 + 0.06, vThin * 0.5 - 0.02, abs(q.y));
  float along = smoothstep(0.5, 0.42, abs(q.x));
  float a = across * along * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uColor, 1.0) * a;
}
`;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

type Box = { x: number; y: number; w: number; h: number };
const centre = (box: Box | null, fallback: [number, number]): [number, number] =>
  box ? [box.x + box.w / 2, box.y + box.h / 2] : fallback;

/**
 * The splash's dot field (see splash-field.ts): the home hero's ink marks on white, with two rings
 * opening out from the cube (`origin`) and an echo from `echo` when given. The marks around `quiet`
 * (the words) stay softer.
 *
 * Kept light so it never stutters: plain WebGL (the home hero's way), every mark worked out on the
 * graphics chip, phones drawing at a pixel ratio of 1.5 at most and any device that keeps dropping
 * frames stepping its resolution down (`FramePacer`); the clock starts on the first
 * frame actually drawn (so a busy first moment never makes it jump), and it draws only until the
 * last ring has left the screen (2.3s, 2.8s with the echo), then holds its last frame. Without
 * WebGL the white simply has no field. `offsetMs`: how far into the moment it starts (a lesson page
 * carrying the intro on).
 */
export function SplashField({
  origin,
  quiet,
  echo,
  echoAt = 1.62,
  offsetMs = 0,
  tone = "ink",
  ringEvery,
  answered = false,
}: {
  origin: RefObject<HTMLElement | null>;
  quiet: RefObject<HTMLElement | null>;
  /** Where the echo ring starts (the new language's pill); none on the lesson entry. */
  echo?: RefObject<HTMLElement | null>;
  /** When the echo starts, in seconds (as the pill lands). */
  echoAt?: number;
  offsetMs?: number;
  /** Ink marks on white (the splash), or white marks on black (the call window). */
  tone?: "ink" | "white";
  /** The call window: a ring opens from the cube every this many seconds until `answered`. */
  ringEvery?: number;
  /** The call is answered: no new ring starts, and one last ring opens out at once. */
  answered?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // Read by the drawing loop each frame, so a change never rebuilds the canvas.
  const live = useRef({ ringEvery, answered });
  live.current = { ringEvery, answered };

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const gl = el.getContext("webgl", {
      alpha: true,
      antialias: false,
      premultipliedAlpha: true,
      powerPreference: "low-power",
    });
    if (!gl) return;
    const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    const program = gl.createProgram();
    if (!vs || !fs || !program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    const white = tone === "white";

    const buffer = gl.createBuffer();
    const aMark = gl.getAttribLocation(program, "aMark");
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(aMark);
    gl.vertexAttribPointer(aMark, 3, gl.FLOAT, false, 0, 0);
    const u = (name: string) => gl.getUniformLocation(program, name);
    const uRes = u("uRes");
    const uOrigin = u("uOrigin");
    const uEcho = u("uEcho");
    const uRingA = u("uRingA");
    const uRingB = u("uRingB");
    const uRingE = u("uRingE");
    const uSize = u("uSize");
    const uStep = u("uStep");
    const uFade = u("uFade");
    const uQuiet = u("uQuiet");
    const uDpr = u("uDpr");
    gl.uniform3f(u("uColor"), white ? 1 : 0.071, white ? 1 : 0.067, white ? 1 : 0.09);
    // White on black reads fainter than ink on white at the same strength.
    gl.uniform1f(u("uBoost"), white ? 1.35 : 1);

    const still = fieldStillAt(echo ? echoAt : undefined);
    const echoRings = [echoRing(echoAt)];
    let count = 0;
    let reach = 1;
    let echoReach = 1;
    let ox = 0;
    let oy = 0;
    // Like the site's other canvases: a device that keeps dropping frames draws fewer pixels.
    const base = basePixelRatio();
    const pacer = new FramePacer();

    const measure = () => {
      const box = el.getBoundingClientRect();
      const w = Math.max(1, box.width);
      const h = Math.max(1, box.height);
      const ratio = canvasPixelRatio(base, pacer.scale);
      el.width = Math.round(w * ratio);
      el.height = Math.round(h * ratio);
      gl.viewport(0, 0, el.width, el.height);
      const field = buildField(w, h, 23);
      count = field.count;
      gl.bufferData(gl.ARRAY_BUFFER, field.points, gl.STATIC_DRAW);
      const local = (node: HTMLElement | null | undefined): Box | null => {
        const r = node?.getBoundingClientRect();
        return r ? { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height } : null;
      };
      [ox, oy] = centre(local(origin.current), [w / 2, h / 2]);
      const [ex, ey] = centre(local(echo?.current), [ox, oy]);
      const far = (x: number, y: number) =>
        Math.max(
          Math.hypot(x, y),
          Math.hypot(w - x, y),
          Math.hypot(x, h - y),
          Math.hypot(w - x, h - y),
        );
      reach = far(ox, oy);
      echoReach = far(ex, ey);
      const words = local(quiet.current);
      gl.uniform2f(uRes, w, h);
      gl.uniform2f(uOrigin, ox, oy);
      gl.uniform2f(uEcho, ex, ey);
      gl.uniform1f(uSize, Math.min(w, h));
      gl.uniform1f(uStep, field.step);
      gl.uniform1f(uDpr, ratio);
      if (words) {
        gl.uniform4f(
          uQuiet,
          words.x + words.w / 2,
          words.y + words.h / 2,
          words.w / 2 + 56,
          words.h / 2 + 44,
        );
      } else {
        gl.uniform4f(uQuiet, w / 2, h / 2, 1, 1);
      }
    };

    const ring = (list: { radius: number; strength: number }[], index: number) =>
      list[index] ? [list[index].radius, list[index].strength] : [0, 0];
    // The call window: when it was answered (seconds), for the last ring and the stop.
    let answeredAt = -1;
    const draw = (t: number) => {
      const ringing = live.current.ringEvery;
      if (ringing && live.current.answered && answeredAt < 0) answeredAt = t;
      const rings = ringing
        ? ringingAt(t, reach, ringing, answeredAt < 0 ? Infinity : answeredAt)
        : ringsAt(t, reach);
      const echoes = ringing
        ? answeredAt < 0
          ? []
          : ringsAt(t, reach, [echoRing(answeredAt)])
        : echo
          ? ringsAt(t, echoReach, echoRings)
          : [];
      gl.uniform1f(uFade, Math.min(1, Math.max(0, t / FIELD_IN_S)));
      gl.uniform2fv(uRingA, ring(rings, 0));
      gl.uniform2fv(uRingB, ring(rings, 1));
      gl.uniform2fv(uRingE, ring(echoes, 0));
      if (ringing) gl.uniform2f(uEcho, ox, oy);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.POINTS, 0, count);
    };

    // The clock starts on the first frame drawn, so a busy first moment never makes the rings jump.
    let begin = -1;
    let last = 0;
    let raf = 0;
    const frame = (now: number) => {
      if (begin < 0) begin = now - offsetMs;
      if (last && pacer.sample(now - last)) measure();
      last = now;
      const t = (now - begin) / 1000;
      draw(t);
      const ringing = live.current.ringEvery;
      const moving = ringing
        ? answeredAt < 0 || t < answeredAt + echoRing(0).duration + 0.05
        : t < still + 0.05;
      if (moving) raf = requestAnimationFrame(frame);
    };
    measure();
    raf = requestAnimationFrame(frame);
    // A real resize (a phone turned) measures again and draws on from the same moment.
    let seen = false;
    const sizer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            if (!seen) {
              seen = true;
              return;
            }
            cancelAnimationFrame(raf);
            measure();
            raf = requestAnimationFrame(frame);
          });
    sizer?.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      sizer?.disconnect();
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [origin, quiet, echo, echoAt, offsetMs, tone]);

  return <canvas ref={canvas} className="uz-splash-field" aria-hidden="true" />;
}
