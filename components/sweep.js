// Ryan's page transition, ported from his site: an iridescent band (a WebGL shader) sweeps left to
// right while a snapshot of the old page is clipped away right behind it, revealing the new page.
// Timing, easing, palette and shader are his: 1100ms sweep with CSS "ease", then a 220ms fade.

const VERT = `attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }`

const FRAG = `
precision mediump float;
uniform vec2 uRes;
uniform float uTime;
uniform float uProgress;
uniform float uAlpha;
uniform float uBandTight;
uniform float uPosStart;
uniform float uPosEnd;
uniform float uHueShift;
uniform float uDirection;
uniform float uWaveAmount;
uniform float uRippleAmount;
uniform float uWaveSpeed;
uniform float uBrightness;
uniform float uSwellAmount;
uniform vec3 uPalA;
uniform vec3 uPalB;
uniform vec3 uPalC;
uniform vec3 uPalD;
#define PI 3.14159265359
vec3 pal(in float t, in vec3 a, in vec3 b, in vec3 c, in vec3 d) { return a + b * cos(2.0 * PI * (c * t + d)); }
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  float axis = mix(uv.x, uv.y, uDirection);
  float cross = mix(uv.y, uv.x, uDirection);
  float pos = uPosStart + uProgress * (uPosEnd - uPosStart);
  float tw = uTime * uWaveSpeed;
  float waveX = sin(cross * 4.2 + tw * 0.08 + 0.3) * 0.004;
  waveX *= uWaveAmount;
  float d = (axis - pos) - waveX;
  float band = exp(-d * d * uBandTight);
  float dhDaxis = -2.0 * d * uBandTight * band;
  vec2 slope;
  slope.x = mix(dhDaxis, 0.0, uDirection);
  slope.y = mix(0.0, dhDaxis, uDirection);
  vec3 N = normalize(vec3(-slope.x * 0.18, slope.y * 0.18, 1.0));
  float behind = max(-d * sign(uPosEnd - uPosStart), 0.0);
  float trail = smoothstep(0.0, 0.08, behind) * (1.0 - smoothstep(0.12, 0.65, behind)) * 0.10;
  float midpointFocus = 4.0 * uProgress * (1.0 - uProgress);
  float halo = exp(-d * d * 2.5) * 0.05 * midpointFocus;
  float intensity = max(band, trail);
  intensity = clamp(intensity + halo * (1.0 - band), 0.0, 1.0);
  float vfade = 1.0;
  float ripple = sin(cross * 12.0 + axis * 3.0 + tw * 0.40) * 0.015 * uRippleAmount;
  float t = N.x * 0.12 + N.y * 0.08 + axis * 0.90 + cross * 0.16 + ripple + uHueShift + uTime * 0.04;
  vec3 col = pal(t, uPalA, uPalB, uPalC, uPalD) * 0.50
           + pal(t - 0.18, uPalA, uPalB, uPalC, uPalD) * 0.25
           + pal(t + 0.18, uPalA, uPalB, uPalC, uPalD) * 0.25;
  col *= uBrightness;
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 L = normalize(vec3(0.35, 0.55, 0.9));
  vec3 H = normalize(L + V);
  float NdotH = clamp(dot(N, H), 0.0, 1.0);
  float NdotV = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = pow(1.0 - NdotV, 3.0);
  float spec = pow(NdotH, 80.0);
  float entryFade = mix(0.2, 1.0, 4.0 * uProgress * (1.0 - uProgress));
  float bodyA = intensity * vfade * uAlpha * entryFade;
  vec3 bodyPM = col * bodyA;
  float highMask = band * vfade * uAlpha * entryFade * uSwellAmount;
  vec3 highEmit = (col * fresnel * 0.55 + vec3(spec) * 1.1) * highMask;
  float highA = (fresnel * 0.4 + spec * 0.9) * highMask;
  gl_FragColor = vec4(bodyPM + highEmit, min(bodyA + highA, 1.0));
}
`

// The cosine palette Ryan's site builds from its coral accent #E97B62 (stops #f57fa8, #e57157, #fdb443).
const PALETTE = {
  a: [0.9871689661184263, 0.609255262188704, 0.46231754382293105],
  b: [0.06645315452445318, 0.16891379805355985, 0.20587327437886394],
  c: [0.5, 0.5, 0.5],
  d: [0.28788955973669705, 0.33614568419204804, 0.08768297778151957],
}

// CSS cubic-bezier, solved for x (same curve as the browser's "ease").
function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by
  const X = (t) => ((ax * t + bx) * t + cx) * t
  const Y = (t) => ((ay * t + by) * t + cy) * t
  const dX = (t) => (3 * ax * t + 2 * bx) * t + cx
  return (x) => {
    let t = x
    for (let i = 0; i < 8; i++) {
      const e = X(t) - x
      const d = dX(t)
      if (Math.abs(e) < 1e-5 || !d) break
      t -= e / d
    }
    return Y(Math.min(1, Math.max(0, t)))
  }
}
const ease = bezier(0.25, 0.1, 0.25, 1)
const inOutCubic = (e) => (e < 0.5 ? 4 * e * e * e : 1 - Math.pow(-2 * e + 2, 3) / 2)

function makeBand(canvas) {
  const gl = canvas.getContext('webgl', {alpha: true, antialias: false, premultipliedAlpha: true})
  if (!gl) return null
  const sh = (type, src) => {
    const s = gl.createShader(type)
    gl.shaderSource(s, src)
    gl.compileShader(s)
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null
  }
  const vs = sh(gl.VERTEX_SHADER, VERT)
  const fs = sh(gl.FRAGMENT_SHADER, FRAG)
  if (!vs || !fs) return null
  const prog = gl.createProgram()
  gl.attachShader(prog, vs)
  gl.attachShader(prog, fs)
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null
  gl.useProgram(prog)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'a')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  const u = (n) => gl.getUniformLocation(prog, n)
  const U = {}
  for (const n of ['uRes', 'uTime', 'uProgress', 'uAlpha', 'uBandTight', 'uPosStart', 'uPosEnd', 'uHueShift', 'uDirection', 'uWaveAmount', 'uRippleAmount', 'uWaveSpeed', 'uBrightness', 'uSwellAmount', 'uPalA', 'uPalB', 'uPalC', 'uPalD'])
    U[n] = u(n)
  const hue = Math.random() * 0.4
  const born = performance.now()
  const size = () => {
    const r = Math.min(devicePixelRatio || 1, 2)
    const b = canvas.getBoundingClientRect()
    const w = Math.max(1, Math.round(b.width * r))
    const h = Math.max(1, Math.round(b.height * r))
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
      gl.viewport(0, 0, w, h)
    }
  }
  const draw = (progress, alpha) => {
    size()
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    if (alpha <= 0) return
    gl.uniform2f(U.uRes, canvas.width, canvas.height)
    gl.uniform1f(U.uTime, (performance.now() - born) / 1000)
    gl.uniform1f(U.uProgress, progress)
    gl.uniform1f(U.uAlpha, alpha)
    gl.uniform1f(U.uBandTight, 14)
    gl.uniform1f(U.uPosStart, -0.2)
    gl.uniform1f(U.uPosEnd, 1.2)
    gl.uniform1f(U.uDirection, 0)
    gl.uniform1f(U.uWaveAmount, 0)
    gl.uniform1f(U.uRippleAmount, 1)
    gl.uniform1f(U.uWaveSpeed, 1)
    gl.uniform1f(U.uBrightness, 1)
    gl.uniform1f(U.uSwellAmount, 0.55)
    gl.uniform1f(U.uHueShift, hue)
    gl.uniform3f(U.uPalA, ...PALETTE.a)
    gl.uniform3f(U.uPalB, ...PALETTE.b)
    gl.uniform3f(U.uPalC, ...PALETTE.c)
    gl.uniform3f(U.uPalD, ...PALETTE.d)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
  return {draw}
}

// One transition layer per page: call start(panel) just before the page changes underneath.
export function createSweep(layer, canvas) {
  const band = makeBand(canvas)
  let raf = 0
  let ghost = null
  const clear = () => {
    cancelAnimationFrame(raf)
    ghost?.remove()
    ghost = null
    band?.draw(0, 0)
  }
  return {
    start(panel) {
      if (!band || !panel) return
      clear()
      // Snapshot of the old page, kept at its scroll position, on top of the new one.
      const from = panel.scrollTop
      ghost = panel.cloneNode(true)
      ghost.removeAttribute('id')
      ghost.setAttribute('aria-hidden', 'true')
      ghost.setAttribute('inert', '')
      ghost.classList.add('ghost')
      ghost.querySelectorAll('.sweep-layer').forEach((n) => n.remove())
      layer.prepend(ghost)
      ghost.scrollTop = from
      const clip = (p) => {
        const e = Math.max(0, Math.min(100, (-0.2 + p * 1.4) * 100))
        if (ghost) ghost.style.clipPath = `inset(0 0 0 ${e}%)`
      }
      clip(0)
      const t0 = performance.now()
      const SWEEP = 1100
      const OUTRO = 220
      const tick = () => {
        const t = performance.now() - t0
        if (t < SWEEP) {
          const p = ease(t / SWEEP)
          clip(p)
          band.draw(p, 1)
        } else if (t < SWEEP + OUTRO) {
          ghost?.remove()
          ghost = null
          band.draw(1, 1 - inOutCubic((t - SWEEP) / OUTRO))
        } else {
          clear()
          return
        }
        raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    },
    clear,
  }
}
