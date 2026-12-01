// Adds everyone featured on ONE HOUR PHOTO to the People index.
//
// For each post on onehour.photo, oldest first:
//   - the subject is already in the People index (same name, or their For/Link points at the post): nothing happens.
//   - otherwise: a new person is created as a DRAFT (so it shows on the Studio's Publish page for review), with
//     the article's photos at full size (not the designed cover), For = "ONE HOUR PHOTO" and Link = the post.
// Every post it has looked at is remembered (document "ohpImport"), so a person you delete or rename is never re-added.
//
// Run by .github/workflows/ohp-people.yml (Fridays around 5pm, or from the Actions tab). Needs SANITY_WRITE_TOKEN (an Editor token) unless DRY_RUN=1.

import {createClient} from '@sanity/client'

const SITE = 'https://www.onehour.photo'
const DRY = process.env.DRY_RUN === '1' || !process.env.SANITY_WRITE_TOKEN
const client = createClient({
  projectId: 'tf3i75mr',
  dataset: 'production',
  apiVersion: '2025-10-01',
  token: process.env.SANITY_WRITE_TOKEN,
  useCdn: false,
  perspective: 'raw',
})

// Post titles that don't start with the subject's name.
const NAMES = {
  'nico-carney': 'Nico Carney',
  'the-army-the-navy-the-music': 'The Army, The Navy',
  'sarah-goddamn-squirm': 'Sarah Squirm',
  'nezza': 'NEZZA',
  'meg-stalter': 'Meg Stalter',
  'holmes-pisses-me-off': 'Holmes',
  'josh-silver-your-new-crush': 'Josh Silver',
}

const STOP = new Set(
  `is has gets makes wants tells says for in takes knows smoked moved wrote pretends stuns shows isn’t isn't just me my at on
   loves does was and with a the to goes talks brings made meets returns reveals keeps will can did had pisses`.split(/\s+/),
)
export function nameFromTitle(title = '') {
  const clean = title
    .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (/^i\s/i.test(clean)) return null // "I Shot …": the subject isn't first
  const out = []
  for (const w of clean.split(' ')) {
    const bare = w.replace(/[,:!.?…’']+$/, '')
    if (out.length && STOP.has(bare.toLowerCase())) break
    out.push(bare)
    if (bare !== w || out.length >= 4) break
  }
  return out.join(' ').trim() || null
}

const norm = (s = '') =>
  s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
const slugify = (s) => norm(s).replace(/ /g, '-')

// Same person: same name, or same last name and first initial (Cat / Catherine Cohen), or their link is the post.
function matches(person, name, slug) {
  if (person.ohpPost === slug || (person.link || '').includes(`/p/${slug}`)) return true
  const a = norm(person.name).split(' ')
  const b = norm(name).split(' ')
  if (a.join(' ') === b.join(' ')) return true
  return a.length > 1 && b.length > 1 && a.at(-1) === b.at(-1) && a[0][0] === b[0][0]
}

const getJSON = async (url) => {
  const r = await fetch(url, {headers: {'user-agent': 'dev.pictures People index importer'}})
  if (!r.ok) throw new Error(`${r.status} ${url}`)
  return r.json()
}

async function archive() {
  const posts = []
  let cursor = null
  for (let i = 0; i < 100; i++) {
    const j = await getJSON(`${SITE}/api/v1/archive?sort=new&limit=12${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)
    posts.push(...(j.posts || []))
    cursor = j.nextCursor
    if (!cursor || !j.posts?.length) break
  }
  return posts.filter((p) => p.type === 'newsletter').reverse() // oldest first
}

// Full-size originals from the article, without the designed cover (the first image) or GIFs.
function photosOf(html = '') {
  const urls = []
  for (const m of html.matchAll(/<img[^>]+src="([^"]+)"/g)) {
    const src = m[1].replace(/&amp;/g, '&')
    const orig = src.match(/https%3A%2F%2Fsubstack-post-media[^"&?\s]*/)
    const url = orig ? decodeURIComponent(orig[0]) : src
    if (!urls.includes(url)) urls.push(url)
  }
  return urls.slice(1).filter((u) => !/\.gif($|\?)/i.test(u))
}

const key = () => Math.random().toString(36).slice(2, 12)

async function main() {
  const people = await client.fetch(`*[_type == "person"]{_id, name, link, ohpPost}`)
  const log = (await client.fetch(`*[_id == "ohpImport"][0]{done}`))?.done || []
  const done = new Set(log)
  const posts = await archive()
  console.log(`${posts.length} posts, ${people.length} people, ${done.size} posts already handled${DRY ? ' (dry run)' : ''}`)

  for (const p of posts) {
    if (done.has(p.slug)) continue
    const name = NAMES[p.slug] || nameFromTitle(p.title)
    const url = `${SITE}/p/${p.slug}`
    const existing = name && people.find((x) => matches(x, name, p.slug))
    if (!name || existing) {
      console.log(`skip  ${p.slug}: ${existing ? `already "${existing.name}"` : 'no name in title'}`)
      done.add(p.slug)
      continue
    }
    const post = await getJSON(`${SITE}/api/v1/posts/${p.slug}`)
    const photos = photosOf(post.body_html)
    console.log(`add   ${p.slug}: "${name}" with ${photos.length} photos`)
    if (DRY) continue

    const images = []
    for (const src of photos) {
      const r = await fetch(src)
      if (!r.ok) {
        console.log(`      couldn't fetch ${src}`)
        continue
      }
      const file = Buffer.from(await r.arrayBuffer())
      const asset = await client.assets.upload('image', file, {filename: src.split('/').pop()})
      images.push({_type: 'image', _key: key(), asset: {_type: 'reference', _ref: asset._id}})
    }
    let id = `person-${slugify(name)}`
    if (people.some((x) => x._id.replace(/^drafts\./, '') === id)) id = `${id}-${slugify(p.slug).slice(0, 12)}`
    await client.createIfNotExists({
      _id: `drafts.${id}`,
      _type: 'person',
      name,
      credit: 'ONE HOUR PHOTO',
      link: url,
      ohpPost: p.slug,
      images,
    })
    people.push({_id: id, name, link: url, ohpPost: p.slug})
    done.add(p.slug)
    // Save progress after each person, so a failure halfway doesn't redo anything.
    await client.createOrReplace({_id: 'ohpImport', _type: 'ohpImport', done: [...done]})
  }
  if (!DRY) await client.createOrReplace({_id: 'ohpImport', _type: 'ohpImport', done: [...done]})
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
