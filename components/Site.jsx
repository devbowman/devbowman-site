'use client'

import {Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react'
import {LOGO_FRAMES} from './logoFrames'
import {autoRows, resolveRows} from '../lib/layout'
import {createSweep} from './sweep'

// Two sides, switched by the pill at the top: Ryan's site, and ONE HOUR PHOTO.
const PANELS = ['dev', 'ohp']
const PANEL_LABELS = {dev: 'Dev Bowman', ohp: 'ONE HOUR PHOTO'}
const SECTIONS = ['about', 'selects', 'people']
const LABELS = {about: 'About', selects: 'Selects', people: 'People index'}

const FALLBACK_EMAIL = 'dev@dev.pictures'
const WIDTHS = [480, 800, 1200, 1600, 2200]

// ---------- addresses ----------
// dev.pictures/#people/catherine-cohen, #selects/parties, #about, #ohp. Old links still land somewhere sensible.
export function parseRoute(hash = '') {
  const [a = '', b = ''] = decodeURIComponent(hash.replace(/^#\/?/, '')).split('/')
  if (a === 'ohp') return {panel: 'ohp', section: 'home', item: null}
  if (a === 'collections') return {panel: 'dev', section: 'selects', item: b || null} // older links
  if (SECTIONS.includes(a)) return {panel: 'dev', section: a, item: b || null}
  return {panel: 'dev', section: 'home', item: null} // '', index, anything else
}
function toHash(r) {
  if (r.panel === 'ohp') return '#ohp'
  if (r.section === 'home') return ''
  return '#' + r.section + (r.item ? '/' + r.item : '')
}

// ---------- pieces ----------
// A drawn ↗, since phones swap the text arrow for an emoji.
function Arrow() {
  return (
    <svg className="arrow" viewBox="0 0 10 10" width="0.62em" height="0.62em" aria-hidden="true">
      <path d="M2 8 8 2M3.2 2H8v4.8" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="square" />
    </svg>
  )
}

// "www.onehour.photo" typed without https:// would otherwise count as a page on dev.pictures.
const fullUrl = (u = '') => (/^(https?:|mailto:|tel:|\/|#)/i.test(u) ? u : u ? `https://${u.replace(/^\/+/, '')}` : u)

const sized = (src, w) => `${src}${src.includes('?') ? '&' : '?'}w=${w}`

const srcSetOf = (p) => {
  const max = Math.max(p.w || 0, 480)
  const set = WIDTHS.filter((w) => w <= max * 1.05)
  return (set.length ? set : [480]).map((w) => `${sized(p.src, w)} ${w}w`).join(', ')
}
const rowSizes = (it) => `(max-width: 700px) 100vw, ${Math.round(it.style['--wd'] * 88)}vw`

// Fetch the first photos of someone's page ahead of time, the same compressed sizes the page will ask for,
// so pointing at their name shows them straight away.
const warmed = new Set()
function warmPerson(x, photos) {
  if (!x || warmed.has(x.id)) return
  warmed.add(x.id)
  const rows = resolveRows(autoRows(x.photos, x.id)).slice(0, 2)
  for (const it of rows.flatMap((r) => r.items)) {
    const p = photos[it.photo]
    if (!p) continue
    const im = new Image()
    im.sizes = rowSizes(it)
    im.srcset = srcSetOf(p)
  }
}

function Img({p, sizes = '50vw', className, cover, eager}) {
  const [ready, setReady] = useState(false)
  if (!p) return null
  return (
    <img
      className={`${className || ''}${ready ? ' ready' : ''}`}
      src={sized(p.src, 1200)}
      srcSet={srcSetOf(p)}
      sizes={sizes}
      width={p.w}
      height={p.h}
      alt={p.alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      style={
        cover
          ? {aspectRatio: '4 / 5', objectFit: 'cover', objectPosition: p.hotspot ? `${p.hotspot.x * 100}% ${p.hotspot.y * 100}%` : '50% 50%'}
          : {aspectRatio: `${p.w} / ${p.h}`}
      }
      onLoad={() => setReady(true)}
      ref={(el) => el?.complete && !ready && setReady(true)}
    />
  )
}

function Flower({size = 16}) {
  return (
    <svg className="flower" width={size} height={size} viewBox="0 0 17 17" aria-hidden="true">
      <g fill="currentColor">
        <circle cx="8.5" cy="3.5" r="3.5" />
        <circle cx="13.5" cy="6.5" r="3.5" />
        <circle cx="11.5" cy="12.5" r="3.5" />
        <circle cx="5.5" cy="12.5" r="3.5" />
        <circle cx="3.5" cy="6.5" r="3.5" />
        <circle cx="8.5" cy="8.5" r="3.5" />
      </g>
      <circle cx="8.5" cy="8.5" r="2.5" fill="var(--paper)" />
    </svg>
  )
}

// The flower beside the current page doubles as the pink mode switch.
function PinkSwitch({pink, toggle}) {
  return (
    <button
      className="flower-btn"
      onClick={toggle}
      aria-pressed={pink}
      aria-label={pink ? 'Back to white' : 'Pink mode'}
      title={pink ? 'Back to white' : 'Pink mode'}
    >
      <Flower />
    </button>
  )
}

// Ryan's cursor: little pink sparkles that drift off and fade behind the pointer.
function Sparkles() {
  const layer = useRef(null)
  useEffect(() => {
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // Matched to Ryan's: one sparkle per pointer move, starting right at the pointer, drifting up to
    // ~50px in any direction while it shrinks and fades over 2.5–5s, quick at first then slowing (ease-out).
    const onMove = (e) => {
      const el = document.createElement('span')
      const size = 16 + Math.random() * 5
      el.className = 'spark'
      el.style.width = el.style.height = `${size}px`
      el.style.margin = `${-size / 2}px 0 0 ${-size / 2}px`
      layer.current?.appendChild(el)
      const angle = Math.random() * Math.PI * 2
      const dist = Math.random() * 50
      const x = e.clientX
      const y = e.clientY
      const a = el.animate(
        [
          {transform: `translate(${x}px, ${y}px) scale(1)`, opacity: 1},
          {transform: `translate(${x + Math.cos(angle) * dist}px, ${y + Math.sin(angle) * dist}px) scale(0)`, opacity: 0},
        ],
        {duration: 2500 + Math.random() * 2400, easing: 'cubic-bezier(0.25, 0.46, 0.45, 0.94)'},
      )
      a.onfinish = () => el.remove()
      // Keep the swarm from piling up on long, fast moves.
      const kids = layer.current?.children
      while (kids && kids.length > 160) kids[0].remove()
    }
    addEventListener('pointermove', onMove, {passive: true})
    return () => removeEventListener('pointermove', onMove)
  }, [])
  return <div className="sparks" ref={layer} aria-hidden="true" />
}

// "Dev", which flicks through the hand-lettered versions on hover.
function Logo() {
  const [frame, setFrame] = useState(-1)
  const timer = useRef(null)
  const run = (times) => {
    clearInterval(timer.current)
    let n = 0
    timer.current = setInterval(() => {
      n++
      if (times && n > times) {
        clearInterval(timer.current)
        setFrame(-1)
        return
      }
      setFrame((f) => (f + 1) % LOGO_FRAMES.length)
    }, 130)
  }
  const stop = () => {
    clearInterval(timer.current)
    setFrame(-1)
  }
  useEffect(() => {
    const t = setTimeout(() => run(LOGO_FRAMES.length * 2), 400)
    return () => {
      clearTimeout(t)
      clearInterval(timer.current)
    }
  }, [])
  const f = LOGO_FRAMES[frame]
  return (
    <span className="logo" aria-hidden="true" onMouseEnter={() => run(0)} onMouseLeave={stop}>
      <span className="logo-t" style={{visibility: f ? 'hidden' : 'visible'}}>
        Dev
      </span>
      {f && (
        <svg className="logo-f" viewBox={f.viewBox} fill="none">
          {f.paths.map((d, i) => (
            <path key={i} d={d} fill="currentColor" />
          ))}
        </svg>
      )}
    </span>
  )
}

function GridIcon({kind}) {
  return kind === 'index' ? (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <rect x="0" y="2" width="14" height="2" fill="currentColor" />
      <rect x="0" y="6" width="14" height="2" fill="currentColor" />
      <rect x="0" y="10" width="14" height="2" fill="currentColor" />
    </svg>
  ) : (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <rect x="0" y="0" width="6" height="6" fill="currentColor" />
      <rect x="8" y="0" width="6" height="6" fill="currentColor" />
      <rect x="0" y="8" width="6" height="6" fill="currentColor" />
      <rect x="8" y="8" width="6" height="6" fill="currentColor" />
    </svg>
  )
}

function Bar({title, mode, setMode, back}) {
  return (
    <div className="bar">
      <h1>
        {back && (
          <button className="back" onClick={back} aria-label={`Back to ${title}`}>
            ←{' '}
          </button>
        )}
        {title}
      </h1>
      {setMode && (
        <div className="views">
          {['index', 'grid'].map((k) => (
            <button
              key={k}
              className="icon"
              aria-label={k === 'index' ? 'Index view' : 'Grid view'}
              aria-pressed={mode === k}
              onClick={() => setMode(k)}
            >
              <GridIcon kind={k} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// The collage: rows of one or two photos.
function Rows({rows, photos, onOpen}) {
  const resolved = useMemo(() => resolveRows(rows), [rows])
  let n = -1
  return (
    <div className="rows">
      {resolved.map((row, ri) => (
        <div className="row" key={ri}>
          {row.items.map((it) => {
            n++
            const i = n
            const p = photos[it.photo]
            if (!p) return null
            return (
              <button key={it.photo + i} className="ph" style={it.style} onClick={() => onOpen(i)} aria-label={`Open ${p.alt}`}>
                <Img p={p} eager={ri < 2} sizes={rowSizes(it)} />
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}
const keysOf = (rows) => rows.flatMap((r) => r.items.map((it) => it.photo))

function Cards({items, onPick}) {
  // On a computer, quietly load the hover photos as soon as the grid shows, so the first flip is instant.
  useEffect(() => {
    if (!canHover()) return
    const all = items.flatMap((x) => x.flips || [])
    if (!all.length) return
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 300))
    const id = idle(() => all.forEach((p) => (new Image().src = sized(p.src, FLIP_W))))
    return () => (window.cancelIdleCallback || clearTimeout)(id)
  }, [items])
  return (
    <div className="cards">
      {items.map((x) => (
        <Card key={x.id} x={x} onPick={onPick} />
      ))}
    </div>
  )
}

// A cover that, on a computer, flips through 5 of its photos as the mouse moves across it
// (each spot always shows the same photo, so moving back goes back). Off it, the cover again.
const FLIP_W = 640 // sharp at card size on a retina screen, ~50 KB each
const canHover = () => typeof matchMedia !== 'undefined' && matchMedia('(hover: hover) and (pointer: fine)').matches
function Card({x, onPick}) {
  const [i, setI] = useState(null)
  const flips = x.flips || []
  const onMove = (e) => {
    if (flips.length < 2 || !canHover()) return
    const r = e.currentTarget.getBoundingClientRect()
    setI(Math.min(flips.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * flips.length))))
  }
  const flip = i != null ? flips[i] : null
  return (
    <button className="card item" style={{'--c': x.color}} onClick={() => onPick(x.slug)}>
      <span className="ph" onMouseMove={onMove} onMouseLeave={() => setI(null)}>
        <Img p={x.cover} cover sizes="(max-width: 700px) 50vw, 25vw" />
        {flip && <img className="flip" src={sized(flip.src, FLIP_W)} alt="" aria-hidden="true" />}
      </span>
      <span>{x.title || x.name}</span>
    </button>
  )
}

// A list down the left (A–Z for people), the chosen one's photos on the right.
function IndexView({items, current, chosen, onPick, onHover, letters, rows, photos, onOpen, intro}) {
  const groups = useMemo(() => {
    if (!letters) return [{letter: '', items}]
    const g = []
    for (const x of items) {
      const l = (x.name || x.title).trim()[0].toUpperCase()
      const L = /[A-Z]/.test(l) ? l : '#'
      if (!g.length || g[g.length - 1].letter !== L) g.push({letter: L, items: []})
      g[g.length - 1].items.push(x)
    }
    return g
  }, [items, letters])
  return (
    <div className={`split${chosen ? ' has-item' : ''}`}>
      <ul className={`index${letters ? '' : ' plain'}`}>
        {groups.map((g) => (
          <li key={g.letter || 'all'}>
            {letters && <span className="letter">{g.letter}</span>}
            <ul>
              {g.items.map((x) => (
                <li key={x.id}>
                  <button
                    className="item"
                    style={{'--c': x.color, color: current?.id === x.id ? x.color : undefined}}
                    aria-current={current?.id === x.id ? 'true' : undefined}
                    onClick={() => onPick(x.slug)}
                    onMouseEnter={onHover ? () => onHover(x.slug) : undefined}
                  >
                    {x.name || x.title}
                  </button>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <section className="photos" key={current?.id}>
        {chosen && current && (
          <h2 className="who" style={{color: current.color}}>
            {current.name || current.title}
          </h2>
        )}
        {intro && <p className="intro">{intro}</p>}
        {rows && <Rows rows={rows} photos={photos} onOpen={onOpen} />}
      </section>
    </div>
  )
}

function Bio({blocks}) {
  if (!blocks?.length)
    return (
      <p>
        Hi! I’m Dev, a film photographer based in Brooklyn.
        <br />
        <br />I run{' '}
        <a className="inline" href="https://www.onehour.photo" target="_blank" rel="noopener">
          ONE HOUR PHOTO
        </a>
        .
      </p>
    )
  return blocks
    .filter((b) => b._type === 'block' && b.children?.some((c) => c.text?.trim()))
    .map((b) => (
      <p key={b._key}>
        {b.children?.map((c) => {
          const link = b.markDefs?.find((d) => c.marks?.includes(d._key) && d._type === 'link')
          return link ? (
            <a key={c._key} className="inline" href={fullUrl(link.href)} target="_blank" rel="noopener">
              {c.text}
            </a>
          ) : (
            <span key={c._key}>{c.text}</span>
          )
        })}
      </p>
    ))
}

function About({about}) {
  const [i, setI] = useState(0)
  const n = about.photos.length
  useEffect(() => {
    if (n < 2) return
    const t = setInterval(() => setI((x) => (x + 1) % n), 3200)
    return () => clearInterval(t)
  }, [n])
  // The address is filled in after the page loads, so it never sits in the page's HTML,
  // where Cloudflare would replace it with "[email protected]" and spam bots could read it.
  const [showEmail, setShowEmail] = useState(false)
  useEffect(() => setShowEmail(true), [])
  const email = about.email || FALLBACK_EMAIL
  return (
    <div className="about">
      <div className="fade">
        {about.photos.map((p, j) => (
          <Img key={p.key} p={p} cover eager={j < 2} className={j === i ? 'on' : ''} sizes="(max-width: 700px) 100vw, 45vw" />
        ))}
      </div>
      <div className="text">
        <h1>About me</h1>
        <Bio blocks={about.bio} />
        <div className="contact">
          {showEmail ? (
            <a className="inline" href={`mailto:${email}`}>
              {email}
            </a>
          ) : (
            <span aria-hidden="true">&nbsp;</span>
          )}
          {about.links.map((l) => (
            <a key={l.url} className="inline" href={fullUrl(l.url)} target="_blank" rel="noopener">
              {l.label}
            </a>
          ))}
        </div>
        <p>Thank you for stopping by.</p>
      </div>
    </div>
  )
}

function Lightbox({keys, i, photos, people, step, close}) {
  const p = photos[keys[i]]
  const touch = useRef(null)
  const img = useRef(null)
  const [zone, setZone] = useState('next')
  if (!p) return null
  const names = p.people.map((id) => people.find((x) => x.id === id)?.name).filter(Boolean)
  const next = photos[keys[(i + 1) % keys.length]]
  const caption = (names.join(', ') || p.project || '') + (names.length && p.credit ? ` for ${p.credit}` : '')
  // On the photo: the left half goes back, the right half goes forward,
  // and when the photo has a link, the middle third opens it.
  // Anywhere off the photo closes it, back to where you were.
  const zoneOf = (x, y) => {
    const r = img.current?.getBoundingClientRect()
    if (!r) return 'next'
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) return 'close'
    if (p.link && x > r.left + r.width / 3 && x < r.right - r.width / 3) return 'link'
    return x < r.left + r.width / 2 ? 'prev' : 'next'
  }
  const onImage = (e) => {
    const z = zoneOf(e.clientX, e.clientY)
    if (z === 'close') close()
    else if (z === 'link') window.open(p.link, '_blank', 'noopener')
    else step(z === 'prev' ? -1 : 1)
  }
  return (
    <div
      className="lightbox"
      role="dialog"
      aria-label={p.alt}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
      onTouchStart={(e) => (touch.current = {x: e.touches[0].clientX, y: e.touches[0].clientY})}
      onTouchEnd={(e) => {
        const s = touch.current
        touch.current = null
        if (!s) return
        const t = e.changedTouches[0]
        const dx = t.clientX - s.x
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(t.clientY - s.y)) {
          e.preventDefault() // a swipe, not a tap
          step(dx < 0 ? 1 : -1)
        }
      }}
    >
      <div className="lb-nav">
        {keys.length > 1 && (
          <>
            <button className="under" onClick={() => step(-1)}>
              Prev
            </button>
            <button className="under" onClick={() => step(1)}>
              Next
            </button>
          </>
        )}
        <button className="under" onClick={close}>
          Close
        </button>
      </div>
      <button
        className={`lb-img go-${zone}`}
        onClick={onImage}
        onMouseMove={(e) => setZone(zoneOf(e.clientX, e.clientY))}
        aria-label={p.link ? 'Previous or next photo; the middle opens the link' : 'Previous or next photo'}
      >
        <img ref={img} key={p.key} src={sized(p.src, 2200)} alt={p.alt} />
      </button>
      {next && next !== p && <link rel="preload" as="image" href={sized(next.src, 2200)} />}
      <p className="lb-cap">
        {p.link ? (
          <a className="lb-link" href={p.link} target="_blank" rel="noopener">
            {caption} <Arrow />
          </a>
        ) : (
          caption
        )}
      </p>
    </div>
  )
}

// ---------- ONE HOUR PHOTO side (unchanged from before) ----------
function PinIcon() {
  return (
    <svg className="pin" viewBox="0 0 24 24" aria-label="Pinned" role="img">
      <path d="M15.6 2.6a1 1 0 0 1 1.4 0l4.4 4.4a1 1 0 0 1 0 1.4l-1.2 1.2a1 1 0 0 1-1.1.2l-3.3 3.3.4 3.3a1 1 0 0 1-.3.8l-1.3 1.3a1 1 0 0 1-1.4 0l-3.2-3.2-5.3 5.3H3.3v-1.4l5.3-5.3-3.2-3.2a1 1 0 0 1 0-1.4l1.3-1.3a1 1 0 0 1 .8-.3l3.3.4 3.3-3.3a1 1 0 0 1 .2-1.1z" />
    </svg>
  )
}
function OhpThumb({frame}) {
  const [ready, setReady] = useState(false)
  return (
    <img
      src={frame.thumb}
      alt={frame.alt}
      loading="lazy"
      decoding="async"
      className={ready ? 'ready' : ''}
      onLoad={() => setReady(true)}
      ref={(el) => el?.complete && !ready && setReady(true)}
    />
  )
}
function Covers({projects}) {
  return (
    <div className="covers">
      {projects.map((p) => (
        <a key={p.key} className="cover" href={p.link} target="_blank" rel="noopener">
          <span className="tile">
            <OhpThumb frame={p.frames[0]} />
            {p.pinned && <PinIcon />}
          </span>
          <span className="cover-label">
            <span className="cover-name">{p.short}</span>
            <span className="cover-title">
              {p.title} <Arrow />
            </span>
          </span>
        </a>
      ))}
    </div>
  )
}

// ---------- the site ----------
export default function Site({site, ohp, initial = null}) {
  const {photos, people, collections} = site
  // The Dev Bowman / ONE HOUR PHOTO switch at the top can be turned off in Site settings;
  // then the ONE HOUR PHOTO side (and /ohp) lead to the home page instead.
  const showSwitch = !!site.showSwitch
  const [route, setRoute] = useState(() =>
    initial && (showSwitch || initial.panel !== 'ohp') ? initial : {panel: 'dev', section: 'home', item: null},
  )
  const [modes, setModes] = useState({people: 'index', selects: 'grid'})
  const [box, setBox] = useState(null) // {keys, i}
  const scroller = useRef(null)
  const pill = useRef(null)
  // Pink mode, remembered per visitor.
  const [pink, setPink] = useState(false)
  useEffect(() => {
    try {
      if (localStorage.getItem('mode') === 'pink') setPink(true)
    } catch {}
  }, [])
  const togglePink = () =>
    setPink((v) => {
      document.documentElement.dataset.mode = v ? '' : 'pink'
      try {
        localStorage.setItem('mode', v ? 'plain' : 'pink')
      } catch {}
      return !v
    })
  useEffect(() => {
    document.documentElement.dataset.mode = pink ? 'pink' : ''
  }, [pink])
  const [knob, setKnob] = useState({x: 0, w: 0})

  // Ryan's page-change sweep: snapshot the page, change it underneath, sweep the snapshot away.
  const sweepLayer = useRef(null)
  const sweepCanvas = useRef(null)
  const sweeper = useRef(null)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    sweeper.current = createSweep(sweepLayer.current, sweepCanvas.current)
    return () => sweeper.current?.clear()
  }, [])
  const wipe = () => sweeper.current?.start(scroller.current)

  const routeRef = useRef(route)
  const listTop = useRef({}) // scroll position of each list, for coming back to it
  const pendingTop = useRef(null)
  const go = useCallback((next, push = true) => {
    const cur = routeRef.current
    let r = {panel: 'dev', section: 'home', item: null, ...next}
    if (!site.showSwitch && r.panel === 'ohp') r = {panel: 'dev', section: 'home', item: null}
    setBox(null)
    if (r.panel === 'dev' && cur.panel === 'dev' && (cur.section !== r.section || cur.item !== r.item)) {
      // Ryan's sweep only plays when you move between sections (Home, About, Selects, People index),
      // not when you click between names or Selects inside one.
      if (cur.section !== r.section) wipe()
      // Leaving a list for one of its names: remember how far down it was.
      if (!cur.item && r.item && cur.section === r.section) listTop.current[cur.section] = scroller.current?.scrollTop || 0
      // Coming back from a name to its list: return there instead of the top.
      const back = cur.item && !r.item && cur.section === r.section && listTop.current[r.section] != null
      pendingTop.current = back ? listTop.current[r.section] : 0
    }
    if (push) {
      const url = '/' + toHash(r)
      if (url !== location.pathname + location.hash) history[push === 'replace' ? 'replaceState' : 'pushState'](null, '', url)
    }
    routeRef.current = r
    setRoute(r)
  }, [])

  // After the page changes underneath, scroll to the top, or back to where the list was.
  useLayoutEffect(() => {
    if (pendingTop.current == null) return
    const top = pendingTop.current
    pendingTop.current = null
    scroller.current?.scrollTo({top})
  }, [route])

  // Follow the address (first load, back and forward).
  useEffect(() => {
    if (location.hash) go(parseRoute(location.hash), false)
    const on = () => go(parseRoute(location.hash), false)
    addEventListener('popstate', on)
    addEventListener('hashchange', on)
    return () => {
      removeEventListener('popstate', on)
      removeEventListener('hashchange', on)
    }
  }, [go])

  // The pill's knob sits under the active side.
  useEffect(() => {
    const place = () => {
      const b = pill.current?.querySelector(`[data-go="${route.panel}"]`)
      if (b) setKnob({x: b.offsetLeft, w: b.offsetWidth})
    }
    place()
    document.fonts?.ready.then(place)
    addEventListener('resize', place)
    return () => removeEventListener('resize', place)
  }, [route.panel])

  // Home collage: the rows from Site settings, or the newest photos laid out automatically.
  const homeRows = useMemo(() => (site.home.length ? site.home : autoRows(site.order.slice(0, 24), 'home')), [site])

  const person = route.section === 'people' ? people.find((x) => x.slug === route.item) || null : null
  const collection = route.section === 'selects' ? collections.find((x) => x.slug === route.item) || null : null
  const mode = route.item ? 'index' : modes[route.section]
  const setMode = (m) => {
    setModes((s) => ({...s, [route.section]: m}))
    if (m === mode) return
    if (route.item && m === 'grid') go({section: route.section})
  }
  // In the index view with nobody picked yet, show the first one (on wide screens).
  const shownPerson = person || (route.section === 'people' && mode === 'index' ? people[0] : null)
  const shownCollection = collection || (route.section === 'selects' && mode === 'index' ? collections[0] : null)
  const personRows = useMemo(() => (shownPerson ? autoRows(shownPerson.photos, shownPerson.id) : null), [shownPerson])
  const collectionRows = useMemo(
    () => (shownCollection ? autoRows(shownCollection.photos, shownCollection.id) : null),
    [shownCollection],
  )

  const open = (rows) => (i) => setBox({keys: keysOf(rows), i})
  const step = useCallback((d) => setBox((b) => (b ? {...b, i: (b.i + d + b.keys.length) % b.keys.length} : b)), [])
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') setBox(null)
      else if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'ArrowLeft') step(-1)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [step])

  // Swipe between the two sides on touch screens: the strip follows the finger, then snaps.
  const strip = useRef(null)
  const drag = useRef(null)
  const offset = (i, px = 0) => `translateX(calc(${-i * 50}% + ${px}px))`
  const pi = PANELS.indexOf(route.panel)
  const onTouchStart = (e) => {
    if (box || e.touches.length !== 1) return
    const t = e.touches[0]
    drag.current = {x: t.clientX, y: t.clientY, t: Date.now(), dx: 0, axis: null}
  }
  const onTouchMove = (e) => {
    const d = drag.current
    if (!d || !showSwitch) return
    const t = e.touches[0]
    const dx = t.clientX - d.x
    const dy = t.clientY - d.y
    if (!d.axis && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) d.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y'
    if (d.axis !== 'x') return
    const atEdge = (pi === 0 && dx > 0) || (pi === PANELS.length - 1 && dx < 0)
    d.dx = atEdge ? dx * 0.3 : dx
    strip.current.style.transition = 'none'
    strip.current.style.transform = offset(pi, d.dx)
  }
  const onTouchEnd = () => {
    const d = drag.current
    drag.current = null
    if (!d || d.axis !== 'x') return
    const speed = Math.abs(d.dx) / Math.max(1, Date.now() - d.t)
    const far = Math.abs(d.dx) > window.innerWidth * 0.18 || (Math.abs(d.dx) > 30 && speed > 0.4)
    let j = pi
    if (far) j = Math.min(PANELS.length - 1, Math.max(0, pi + (d.dx < 0 ? 1 : -1)))
    strip.current.style.transition = ''
    strip.current.style.transform = offset(j)
    if (j !== pi) go(j === 1 ? {panel: 'ohp'} : {panel: 'dev', section: lastDev.current.section, item: lastDev.current.item})
  }
  // Remember where you were on Ryan's side, so sliding back returns there.
  const lastDev = useRef(route)
  if (route.panel === 'dev') lastDev.current = route

  // On phones the sidebar is a bar across the top; the title bar below it sticks right under it.
  const side = useRef(null)
  useEffect(() => {
    const el = side.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--sideh', `${Math.ceil(el.getBoundingClientRect().height)}px`))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Hover flips for each Select: 5 photos spread across the whole Select (start, ¼, ½, ¾, end), never the cover itself.
  const selectCards = useMemo(
    () =>
      collections.map((c) => {
        const same = (p) => c.cover && (p.key === c.cover.key || (p.asset && p.asset === c.cover.asset) || (p.same && p.same === c.cover.same))
        const pool = c.photos.map((k) => photos[k]).filter((p) => p && !same(p))
        const at = pool.length <= 5 ? pool.map((_, i) => i) : [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * (pool.length - 1)))
        return {...c, flips: [...new Set(at)].map((i) => pool[i])}
      }),
    [collections, photos],
  )

  // Phones and tablets: the sections sit behind a Menu button (Ryan's design).
  const [menu, setMenu] = useState(false)
  useEffect(() => setMenu(false), [route])
  useEffect(() => {
    if (!menu) return
    const k = (e) => e.key === 'Escape' && setMenu(false)
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [menu])

  const nav = (s) => {
    setMenu(false)
    go({section: s})
  }

  let view = null
  if (route.section === 'home') {
    view = <Rows rows={homeRows} photos={photos} onOpen={open(homeRows)} />
  } else if (route.section === 'people') {
    view = (
      <>
        <Bar title="People index" mode={mode} setMode={setMode} back={person ? () => go({section: 'people'}) : null} />
        {mode === 'grid' ? (
          <Cards items={people.map((x) => ({...x, cover: photos[x.photos[0]]}))} onPick={(slug) => go({section: 'people', item: slug})} />
        ) : (
          <IndexView
            items={people}
            current={shownPerson}
            chosen={!!person}
            letters
            onPick={(slug) => go({section: 'people', item: slug})}
            // On a computer, pointing at a name shows their page (the address follows, without filling up Back).
            onHover={(slug) => {
              if (!canHover() || innerWidth <= 900) return
              // Get the names just above and below ready too, since the mouse is probably heading there.
              const at = people.findIndex((x) => x.slug === slug)
              for (const d of [1, -1, 2, -2]) warmPerson(people[at + d], photos)
              if (slug !== route.item) go({section: 'people', item: slug}, 'replace')
            }}
            rows={personRows}
            photos={photos}
            onOpen={personRows ? open(personRows) : null}
          />
        )}
      </>
    )
  } else if (route.section === 'selects') {
    view = (
      <>
        <Bar title="Selects" mode={mode} setMode={setMode} back={collection ? () => go({section: 'selects'}) : null} />
        {mode === 'grid' ? (
          <Cards
            items={selectCards}
            onPick={(slug) => go({section: 'selects', item: slug})}
          />
        ) : (
          <IndexView
            items={collections}
            current={shownCollection}
            chosen={!!collection}
            onPick={(slug) => go({section: 'selects', item: slug})}
            rows={collectionRows}
            photos={photos}
            onOpen={collectionRows ? open(collectionRows) : null}
            intro={shownCollection?.intro}
          />
        )}
      </>
    )
  } else if (route.section === 'about') {
    view = <About about={site.about} />
  }

  return (
    <div className={`site${showSwitch ? '' : ' no-switch'}`}>
      {showSwitch && (
        <header className={`top on-${route.panel}`}>
          <nav className="pill" aria-label="Sides" ref={pill}>
            <span className="knob" style={{width: knob.w, transform: `translateX(${knob.x}px)`}} />
            {PANELS.map((k) => (
              <button
                key={k}
                data-go={k}
                aria-current={route.panel === k ? 'page' : undefined}
                onClick={() => go(k === 'ohp' ? {panel: 'ohp'} : {...lastDev.current, panel: 'dev'})}
              >
                {PANEL_LABELS[k]}
              </button>
            ))}
          </nav>
        </header>
      )}

      <main
        className="strip"
        ref={strip}
        style={{transform: offset(pi)}}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
      >
        <section
          className={`panel dev-panel${box ? ' locked' : ''}`}
          aria-label="Dev Bowman"
          ref={scroller}
          // On a phone, with one person (or Select) open, tapping anywhere that isn't a photo,
          // a link or the menu goes back to the list.
          onClick={(e) => {
            if (!route.item || !['people', 'selects'].includes(route.section)) return
            if (!window.matchMedia('(max-width: 900px)').matches) return
            if (e.target.closest('.ph, a, button, input, .side, .bar, .lightbox')) return
            go({section: route.section})
          }}
        >
          <div className="shell">
            <aside className={`side${menu ? ' open' : ''}`} ref={side}>
              <span className="nav-row">
                <button className="nav-link home-link" onClick={() => go({section: 'home'})} aria-label="Dev Bowman, home">
                  <Logo />
                </button>
                {route.section === 'home' && <PinkSwitch pink={pink} toggle={togglePink} />}
              </span>
              <button className="nav-link menu-btn" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
                {menu ? 'Close' : 'Menu'}
              </button>
              <nav className="nav" aria-label="Main">
                {SECTIONS.map((s) => (
                  <span className="nav-row" key={s}>
                    <button
                      className="nav-link"
                      aria-current={route.section === s ? 'page' : undefined}
                      onClick={() => nav(s)}
                    >
                      {LABELS[s]}
                    </button>
                    {route.section === s && <PinkSwitch pink={pink} toggle={togglePink} />}
                  </span>
                ))}
              </nav>
            </aside>
            <div className={`view view-${route.section}`}>{view}</div>
          </div>
        </section>

        <section className="panel ohp-panel" aria-label="ONE HOUR PHOTO">
          <div className="wrap">
            {ohp.length ? (
              <>
                <a className="ohp-intro" href="https://www.onehour.photo" target="_blank" rel="noopener">
                  <span>{site.ohpIntro || 'My weekly Substack featuring portraits and interviews, all shot on film.'} <Arrow />
                  </span>
                </a>
                <Covers projects={ohp} />
              </>
            ) : (
              <p className="empty">
                Read ONE HOUR PHOTO at <a href="https://www.onehour.photo">onehour.photo</a>.
              </p>
            )}
          </div>
        </section>
      </main>

      <div className="sweep-layer" ref={sweepLayer} aria-hidden="true">
        <canvas ref={sweepCanvas} />
      </div>
      <Sparkles />
      {box && <Lightbox keys={box.keys} i={box.i} photos={photos} people={people} step={step} close={() => setBox(null)} />}
    </div>
  )
}
