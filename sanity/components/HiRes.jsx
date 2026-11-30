import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {Badge, Box, Button, Card, Flex, Grid, Heading, Stack, Text} from '@sanity/ui'
import {useClient} from 'sanity'

// "Hi-res": every photo smaller than LIMIT pixels on its long side, and a drop zone for the originals.
// Each dropped file is matched to its low-res copy by how it looks (so file names don't matter),
// then swapped in everywhere that photo is used: its shoot, the home page, About, Select covers.
// People, Selects, captions and the photo's place on the home page all stay.
const LIMIT = 2000

const QUERY = `*[_type == "project" && !(_id in path("drafts.**"))] | order(coalesce(orderRank, "") asc){
  _id, title, "imgs": images[defined(asset)]{_key, "ref": asset._ref}
}`

const parse = (ref) => {
  const m = /^image-([a-zA-Z0-9]+)-(\d+)x(\d+)-(\w+)$/.exec(ref || '')
  return m ? {id: m[1], w: +m[2], h: +m[3], ext: m[4]} : null
}

// A 256-bit difference hash of an image (or part of it): small = same picture.
function dhash(src, sx = 0, sy = 0, sw = src.width, sh = src.height) {
  const c = document.createElement('canvas')
  c.width = 17
  c.height = 16
  const x = c.getContext('2d', {willReadFrequently: true})
  x.drawImage(src, sx, sy, sw, sh, 0, 0, 17, 16)
  const d = x.getImageData(0, 0, 17, 16).data
  const g = []
  for (let i = 0; i < d.length; i += 4) g.push(d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11)
  const bits = new Uint8Array(256)
  for (let y = 0; y < 16; y++) for (let k = 0; k < 16; k++) bits[y * 16 + k] = g[y * 17 + k] < g[y * 17 + k + 1] ? 1 : 0
  return bits
}
const dist = (a, b) => {
  let n = 0
  for (let i = 0; i < 256; i++) n += a[i] !== b[i]
  return n
}
const loadImg = (url) =>
  new Promise((res, rej) => {
    const i = new Image()
    i.crossOrigin = 'anonymous'
    i.onload = () => res(i)
    i.onerror = rej
    i.src = url
  })

// Hashes of a big file, cropped a few ways to a given shape, since the low-res copy may be a crop.
function cropHashes(bmp, ratio) {
  const out = []
  const r0 = bmp.width / bmp.height
  if (Math.abs(r0 - ratio) / ratio < 0.02) return [dhash(bmp)]
  if (ratio < r0) {
    const sw = bmp.height * ratio
    for (const f of [0, 0.25, 0.5, 0.75, 1]) out.push(dhash(bmp, (bmp.width - sw) * f, 0, sw, bmp.height))
  } else {
    const sh = bmp.width / ratio
    for (const f of [0, 0.25, 0.5, 0.75, 1]) out.push(dhash(bmp, 0, (bmp.height - sh) * f, bmp.width, sh))
  }
  return out
}

// Put the new photo wherever the old one is used.
function swapRefs(node, from, to) {
  let hit = false
  const walk = (o) => {
    if (Array.isArray(o)) return o.forEach(walk)
    if (!o || typeof o !== 'object') return
    if (o.asset && o.asset._ref === from) {
      o.asset = {...o.asset, _ref: to}
      delete o.crop // the old crop was for the old file
      hit = true
    }
    Object.values(o).forEach(walk)
  }
  walk(node)
  return hit
}

export function HiRes() {
  const client = useClient({apiVersion: '2025-10-01'})
  const {projectId, dataset} = client.config()
  const url = (ref, w) => {
    const p = parse(ref)
    return p && `https://cdn.sanity.io/images/${projectId}/${dataset}/${p.id}-${p.w}x${p.h}.${p.ext}?w=${w}&auto=format`
  }
  const [shoots, setShoots] = useState(null)
  const [log, setLog] = useState([]) // {name, status, ref?, options?}
  const [over, setOver] = useState(false)
  const hashes = useRef(new Map()) // ref -> bits
  const fileInput = useRef(null)
  const target = useRef(null) // a specific photo picked by clicking

  const load = useCallback(() => client.fetch(QUERY).then(setShoots).catch(() => setShoots([])), [client])
  useEffect(() => {
    load()
  }, [load])

  const low = useMemo(
    () =>
      (shoots || [])
        .map((s) => ({...s, imgs: s.imgs.filter((i) => Math.max(parse(i.ref)?.w || 0, parse(i.ref)?.h || 0) < LIMIT)}))
        .filter((s) => s.imgs.length),
    [shoots],
  )
  const lowList = useMemo(() => low.flatMap((s) => s.imgs.map((i) => ({...i, shoot: s._id, title: s.title}))), [low])
  const total = lowList.length

  const hashOf = async (ref) => {
    if (!hashes.current.has(ref)) hashes.current.set(ref, dhash(await loadImg(url(ref, 256))))
    return hashes.current.get(ref)
  }

  const replace = async (oldRef, file) => {
    const asset = await client.assets.upload('image', file, {filename: file.name})
    const newRef = asset._id
    const docs = await client.fetch('*[references($r)]', {r: oldRef}, {perspective: 'raw'})
    const tx = client.transaction()
    for (const doc of docs) {
      const copy = structuredClone(doc)
      if (swapRefs(copy, oldRef, newRef)) {
        const {_rev, _updatedAt, _createdAt, ...rest} = copy
        tx.createOrReplace(rest)
      }
    }
    await tx.commit({visibility: 'async'})
    hashes.current.delete(oldRef)
    return newRef
  }

  const note = (name, patch) => setLog((l) => l.map((x) => (x.name === name ? {...x, ...patch} : x)))

  const handle = async (files) => {
    files = files.filter((f) => f.type.startsWith('image/'))
    if (!files.length) return
    const chosen = target.current
    target.current = null
    setLog((l) => [...files.map((f) => ({name: f.name, status: 'Looking…'})), ...l])

    // Clicked a photo first: that file replaces that photo.
    if (chosen) {
      const f = files[0]
      try {
        await replace(chosen, f)
        note(f.name, {status: 'Replaced', ref: chosen})
      } catch (e) {
        note(f.name, {status: `Couldn't replace: ${e.message || e}`})
      }
      return load()
    }

    for (const ref of lowList.map((x) => x.ref)) await hashOf(ref).catch(() => null)
    const taken = new Set()
    for (const f of files) {
      try {
        const bmp = await createImageBitmap(f)
        const scored = []
        for (const p of lowList) {
          if (taken.has(p.ref)) continue
          const h = hashes.current.get(p.ref)
          if (!h) continue
          const {w, h: ht} = parse(p.ref)
          const best = Math.min(...cropHashes(bmp, w / ht).map((x) => dist(x, h)))
          scored.push({p, d: best})
        }
        scored.sort((a, b) => a.d - b.d)
        const [a, b] = scored
        if (a && a.d <= 26 && (!b || b.d - a.d >= 12)) {
          taken.add(a.p.ref)
          note(f.name, {status: 'Replacing…', ref: a.p.ref})
          await replace(a.p.ref, f)
          note(f.name, {status: `Replaced · ${a.p.title}`})
        } else {
          note(f.name, {status: 'Not sure which photo this is. Pick it:', file: f, options: scored.slice(0, 4).map((x) => x.p)})
        }
      } catch (e) {
        note(f.name, {status: `Couldn't read this file: ${e.message || e}`})
      }
    }
    load()
  }

  const choose = async (entry, ref) => {
    note(entry.name, {status: 'Replacing…', options: null, ref})
    try {
      await replace(ref, entry.file)
      note(entry.name, {status: 'Replaced', file: null})
    } catch (e) {
      note(entry.name, {status: `Couldn't replace: ${e.message || e}`})
    }
    load()
  }

  const pickFor = (ref) => {
    target.current = ref
    fileInput.current?.click()
  }

  return (
    <Box padding={4} style={{maxWidth: 1100, margin: '0 auto'}}>
      <Stack space={4}>
        <Heading size={2}>Hi-res</Heading>
        <Text muted size={1}>
          Photos under {LIMIT}px on their longest side. Drop your originals below, as many as you like, in any order and with any
          file names: each one is matched to its low-res copy by how it looks and swapped in everywhere that photo is used. Its people,
          Selects, caption and spot on the home page stay. Or click a photo to replace just that one. Changes go live in about a minute.
        </Text>

        <Card
          padding={5}
          radius={3}
          border
          tone={over ? 'primary' : 'transparent'}
          style={{borderStyle: 'dashed', textAlign: 'center', cursor: 'pointer'}}
          onClick={() => fileInput.current?.click()}
          onDragOver={(e) => {
            e.preventDefault()
            setOver(true)
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault()
            setOver(false)
            handle([...e.dataTransfer.files])
          }}
        >
          <Text>Drop originals here, or click to choose files</Text>
        </Card>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            handle([...e.currentTarget.files])
            e.currentTarget.value = ''
          }}
        />

        {log.length > 0 && (
          <Stack space={2}>
            {log.map((x) => (
              <Card key={x.name} padding={2} radius={2} border>
                <Stack space={2}>
                  <Flex gap={2} align="center">
                    {x.ref && <img src={url(x.ref, 80)} alt="" style={{width: 32, height: 40, objectFit: 'cover'}} />}
                    <Text size={1} weight="medium">
                      {x.name}
                    </Text>
                    <Text size={1} muted>
                      {x.status}
                    </Text>
                  </Flex>
                  {x.options && (
                    <Flex gap={2} wrap="wrap">
                      {x.options.map((p) => (
                        <Card key={p.ref} as="button" type="button" padding={0} radius={2} border onClick={() => choose(x, p.ref)} style={{cursor: 'pointer'}}>
                          <img src={url(p.ref, 160)} alt="" style={{display: 'block', width: 80, height: 100, objectFit: 'cover'}} />
                        </Card>
                      ))}
                      <Button mode="bleed" text="Skip" onClick={() => note(x.name, {status: 'Skipped', options: null, file: null})} />
                    </Flex>
                  )}
                </Stack>
              </Card>
            ))}
          </Stack>
        )}

        {shoots === null ? (
          <Text muted>Loading…</Text>
        ) : total === 0 ? (
          <Card padding={4} radius={2} tone="positive">
            <Text>Every photo is at least {LIMIT}px.</Text>
          </Card>
        ) : (
          <Stack space={4}>
            <Text size={1}>
              <Badge tone="caution">{total}</Badge> low-res photo{total === 1 ? '' : 's'}
            </Text>
            {low.map((s) => (
              <Stack space={2} key={s._id}>
                <Text size={1} weight="semibold">
                  {s.title}
                </Text>
                <Grid columns={[3, 5, 8]} gap={2}>
                  {s.imgs.map((i) => (
                    <Card
                      key={i._key}
                      as="button"
                      type="button"
                      radius={2}
                      onClick={() => pickFor(i.ref)}
                      title="Click to replace this photo"
                      style={{padding: 0, cursor: 'pointer', overflow: 'hidden', position: 'relative'}}
                    >
                      <img src={url(i.ref, 240)} alt="" loading="lazy" style={{display: 'block', width: '100%', aspectRatio: '4 / 5', objectFit: 'cover'}} />
                      <span style={{position: 'absolute', bottom: 3, left: 3, background: '#fff', fontSize: 10, padding: '1px 4px', borderRadius: 3}}>
                        {parse(i.ref).w}×{parse(i.ref).h}
                      </span>
                    </Card>
                  ))}
                </Grid>
              </Stack>
            ))}
          </Stack>
        )}
      </Stack>
    </Box>
  )
}
