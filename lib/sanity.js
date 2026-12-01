import {createClient, groq} from 'next-sanity'
import {projectId, dataset, apiVersion} from '../sanity/env'

export const client = createClient({projectId, dataset, apiVersion, useCdn: false}) // fresh data at build time

const imageFields = `_key, "url": asset->url, "asset": asset._ref, "w": asset->metadata.dimensions.width, "h": asset->metadata.dimensions.height, crop, hotspot, alt, caption, credit, link, "tags": tags[]._ref, "people": people[]._ref, "same": asset->metadata.blurHash`

export const siteQuery = groq`{
  "settings": *[_id == "siteSettings"][0]{
    bio, email, links, ohpIntro, showOhpSwitch,
    "portrait": portrait{${imageFields}},
    "aboutPhotos": aboutPhotos[]{${imageFields}},
    "home": home[]{"items": items[]{size, x, y, "image": image{${imageFields}}}}
  },
  "covers": *[_type == "ohpCover" && !(_id in path("drafts.**"))] | order(coalesce(orderRank, "") asc){feature, photo, name, hidden, pinned, coverUrl, postTitle, postInfo, postDate, frames, "image": image{${imageFields}}},
  "all": *[_type == "project" && !(_id in path("drafts.**"))] | order(coalesce(orderRank, "") asc, _createdAt desc){
    _id, _createdAt, title, info, year, link, "images": images[]{${imageFields}}
  },
  "categories": *[_type == "category" && !(_id in path("drafts.**"))] | order(coalesce(orderRank, "~") asc, title asc){_id, title, intro, color, photoOrder, "cover": cover{${imageFields}}},
  "people": *[_type == "person" && !(_id in path("drafts.**")) && hidden != true]{_id, name, color, credit, link, "images": images[]{${imageFields}}}
}`

// The crop drawn in the Studio, as pixel sizes. Sanity stores it as fractions trimmed off each side.
function cropped(img) {
  const c = img?.crop
  if (!c || !img.w || !img.h) return {w: img?.w, h: img?.h, rect: null}
  const x = Math.round(img.w * (c.left || 0))
  const y = Math.round(img.h * (c.top || 0))
  const w = Math.round(img.w * (1 - (c.left || 0) - (c.right || 0)))
  const h = Math.round(img.h * (1 - (c.top || 0) - (c.bottom || 0)))
  if (w <= 0 || h <= 0 || (w === img.w && h === img.h)) return {w: img.w, h: img.h, rect: null}
  return {w, h, rect: `${x},${y},${w},${h}`}
}

// A Sanity CDN link for an image, with its Studio crop applied first.
export function imgUrl(img, params) {
  const p = new URLSearchParams()
  const {rect} = cropped(img)
  if (rect) p.set('rect', rect)
  for (const [k, v] of Object.entries(params)) p.set(k, String(v))
  return `${img.url}?${p}`
}

// Build a Sanity CDN URL cropped to 4:5 around the hotspot.
function sanityImg(img, w, crop = true) {
  if (!img?.url) return null
  const p = new URLSearchParams({w: String(w), auto: 'format', q: '80'})
  const {rect} = cropped(img)
  if (rect) p.set('rect', rect)
  if (crop) {
    p.set('h', String(Math.round(w * 1.25)))
    p.set('fit', 'crop')
    if (img.hotspot) {
      p.set('crop', 'focalpoint')
      p.set('fp-x', String(img.hotspot.x))
      p.set('fp-y', String(img.hotspot.y))
    }
  }
  return `${img.url}?${p}`
}

// "Bridal" -> "bridal", "Events & Parties" -> "events-parties". Used for addresses like dev.pictures/bridal.
export const RESERVED = ['studio', 'api', 'all', 'ohp-feed.json', 'index', '404', 'people', 'collections', 'about', 'ohp', 'selects', 'fonts']
export function tagSlug(title = '') {
  const s = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return RESERVED.includes(s) ? `${s}-photos` : s
}

// The People index palette (from Dev's color pairs, without the off-white and black).
export const PALETTE = ['#3E68CA', '#ED4229', '#EFB73A', '#63D7BC', '#00320D', '#A5CEF9', '#502F06', '#FECDE3', '#FD3E95']
const hash = (s = '') => {
  let h = 0
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h
}

// One photo as the front end uses it. `src` already has the Studio crop applied; add w= for a size.
function photo(img, fallbackAlt, key) {
  if (!img?.url) return null
  const {w, h} = cropped(img)
  const base = imgUrl(img, {auto: 'format', q: 82})
  return {
    key: key || img._key || img.asset,
    asset: img.asset || null,
    src: base,
    w: w || 1200,
    h: h || 1500,
    alt: img.alt || fallbackAlt || 'Photograph by Dev Bowman',
    caption: img.caption || '',
    credit: img.credit || '',
    link: img.link || null,
    tags: (img.tags || []).filter(Boolean),
    people: (img.people || []).filter(Boolean),
    hotspot: img.hotspot || null,
    same: img.same || null, // identical pictures share this, even when uploaded twice
  }
}

export const slugify = (s = '') =>
  s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

// For working offline: SANITY_FIXTURE=path/to/data.json npm run build uses a saved copy of the query's result.
async function fetchSite() {
  if (process.env.SANITY_FIXTURE) {
    const {readFile} = await import('node:fs/promises')
    return JSON.parse(await readFile(process.env.SANITY_FIXTURE, 'utf8'))
  }
  return client.fetch(siteQuery)
}

export async function getSite() {
  const data = await fetchSite()
  const s = data.settings || {}

  // Every published photo, newest project first, each once.
  const photos = {}
  const order = []
  const byAsset = {}
  for (const p of data.all || []) {
    for (const img of p.images || []) {
      const ph = photo(img, p.title, `${p._id}-${img._key}`)
      if (!ph) continue
      ph.project = p.title
      if (!ph.link && p.link) ph.link = p.link // the shoot's link, unless the photo has its own
      if (!ph.caption && p.info) ph.caption = [p.info, p.year].filter(Boolean).join(' · ')
      photos[ph.key] = ph
      order.push(ph.key)
      if (ph.asset && !byAsset[ph.asset]) byAsset[ph.asset] = ph.key
    }
  }

  // Photos uploaded straight to a person in the People index (not part of a Shoot).
  const own = {}
  for (const x of data.people || []) {
    own[x._id] = []
    for (const img of x.images || []) {
      const ph = photo(img, x.name, `${x._id}-${img._key}`)
      if (!ph) continue
      ph.people = [x._id, ...ph.people.filter((id) => id !== x._id)]
      if (!ph.credit && x.credit) ph.credit = x.credit // the person's For and Link, unless the photo has its own
      if (!ph.link && x.link) ph.link = x.link
      photos[ph.key] = ph
      order.push(ph.key)
      own[x._id].push(ph.key)
      if (ph.asset && !byAsset[ph.asset]) byAsset[ph.asset] = ph.key
    }
  }

  // The same picture uploaded twice (e.g. to a person and to a Shoot they're tagged in) shows once.
  // The first copy is kept and picks up a link from the other if it has none.
  const dedupe = (keys) => {
    const seen = new Map()
    const out = []
    for (const k of new Set(keys)) {
      const ph = photos[k]
      const kept = ph.same && seen.get(ph.same)
      if (kept) {
        if (!photos[kept].link && ph.link) photos[kept].link = ph.link
        continue
      }
      if (ph.same) seen.set(ph.same, k)
      out.push(k)
    }
    return out
  }

  // People index: everyone with photos, A to Z. Their own photos first, then Shoot photos they're tagged in.
  const people = (data.people || [])
    .map((x) => ({
      id: x._id,
      name: x.name,
      color: x.color || null,
      photos: dedupe([...own[x._id], ...order.filter((k) => photos[k].people.includes(x._id))]),
    }))
    .filter((x) => x.name && x.photos.length)
    .sort((a, b) => a.name.localeCompare(b.name, 'en', {sensitivity: 'base'}))
  // No color set in the Studio: one from the palette, picked from the name so it stays put between builds,
  // and never the same as the name just above it.
  let prev = null
  for (const x of people) {
    if (!x.color) {
      let i = hash(x.name) % PALETTE.length
      if (PALETTE[i] === prev) i = (i + 1) % PALETTE.length
      x.color = PALETTE[i]
    }
    prev = x.color
  }
  const taken = new Set([...RESERVED, ...(data.categories || []).map((c) => tagSlug(c.title))])
  for (const x of people) {
    let slug = slugify(x.name) || 'person'
    while (taken.has(slug)) slug += '-2'
    taken.add(slug)
    x.slug = slug
  }

  // Selects: the Studio's Selects (category docs) in their order, with at least one photo.
  const collections = (data.categories || [])
    .map((c) => {
      // The order set by dragging on the Select's page in the Studio; anything not placed yet follows, newest shoots first.
      const placed = new Map((c.photoOrder || []).map((k, i) => [k, i]))
      const ids = order
        .filter((k) => photos[k].tags.includes(c._id))
        .map((k, i) => [k, placed.has(k) ? placed.get(k) : placed.size + i])
        .sort((a, b) => a[1] - b[1])
        .map(([k]) => k)
      const cover = c.cover?.url ? photo(c.cover, c.title, `cover-${c._id}`) : ids.length ? photos[ids[0]] : null
      return {id: c._id, title: c.title, slug: tagSlug(c.title), intro: c.intro || '', color: c.color || null, cover, photos: ids}
    })
    .filter((c) => c.photos.length)
  // Selects with no color set: one of the stronger palette colors, picked from the name, each one different.
  const STRONG = ['#3E68CA', '#ED4229', '#FD3E95', '#00320D', '#502F06']
  const used = new Set(collections.map((c) => c.color).filter(Boolean))
  for (const c of collections) {
    if (c.color) continue
    const pool = STRONG.some((x) => !used.has(x)) ? STRONG : PALETTE
    let i = hash(c.title) % pool.length
    for (let n = 0; n < pool.length && used.has(pool[i]); n++) i = (i + 1) % pool.length
    c.color = pool[i]
    used.add(c.color)
  }

  // Home: the rows laid out in Site settings. A photo picked there that also lives in a project
  // keeps that project's people and caption, so it can open with the right name.
  const extra = {}
  const home = (s.home || [])
    .map((row, ri) => ({
      items: (row.items || [])
        .map((it, ii) => {
          if (!it.image?.url) return null
          let key = it.image.asset && byAsset[it.image.asset]
          if (!key) {
            const ph = photo(it.image, null, `home-${ri}-${ii}`)
            if (!ph) return null
            extra[ph.key] = ph
            key = ph.key
          }
          return {photo: key, size: it.size || 'M', x: it.x || 'center', y: it.y || 'top'}
        })
        .filter(Boolean),
    }))
    .filter((r) => r.items.length)

  const aboutPhotos = (s.aboutPhotos || []).map((img, i) => photo(img, 'Dev Bowman', `about-${i}`)).filter(Boolean)
  if (!aboutPhotos.length && s.portrait?.url) aboutPhotos.push(photo(s.portrait, 'Dev Bowman', 'portrait'))

  const covers = (data.covers || [])
    .filter((c) => c.feature)
    .map((c) => ({
      feature: c.feature,
      photo: c.photo || 1,
      name: c.name || null,
      hidden: !!c.hidden,
      pinned: !!c.pinned,
      postDate: c.postDate || null,
      coverUrl: c.coverUrl || null,
      saved: c.postTitle && c.frames?.length ? {title: c.postTitle, info: c.postInfo || '', frames: c.frames} : null,
      image: c.image?.url ? {thumb: sanityImg(c.image, 900), full: sanityImg(c.image, 1800, false), alt: c.name || ''} : null,
    }))

  return {
    photos: {...photos, ...extra},
    order,
    people,
    collections,
    home,
    covers,
    about: {photos: aboutPhotos, bio: s.bio || null, email: s.email || null, links: s.links || []},
    ohpIntro: s.ohpIntro || null,
    showSwitch: s.showOhpSwitch === true, // off unless switched on in Site settings
  }
}
