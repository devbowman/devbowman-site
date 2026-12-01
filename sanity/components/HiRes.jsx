import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {Badge, Box, Button, Card, Flex, Grid, Heading, Stack, Text} from '@sanity/ui'
import {useClient} from 'sanity'

// "Hi-res": a drop zone that compares each file with every photo on the site by how it looks (file names don't matter).
// Bigger version of a photo you have: uploaded, swapped in everywhere that photo is used (its shoots, the home page,
// About, Select covers), and the old file deleted once nothing uses it. Same size or smaller: nothing uploaded.
// Not on the site: nothing uploaded unless you pick a shoot for it. Below it, every photo under LIMIT px.
const LIMIT = 2000

// Shoots first, then people in the People index.
const QUERY = `*[_type in ["project", "person"] && !(_id in path("drafts.**"))] | order(_type desc, lower(coalesce(title, name, "")) asc){
  _id, _type, "title": coalesce(title, name), "imgs": coalesce(images, [])[defined(asset)]{_key, "ref": asset._ref}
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

function ShootSelect({shoots, label, onPick}) {
  return (
    <select
      defaultValue=""
      onChange={(e) => {
        const v = e.currentTarget.value
        e.currentTarget.value = ''
        if (v) onPick(v)
      }}
      style={{font: 'inherit', fontSize: 13, padding: '5px 8px', borderRadius: 4, maxWidth: 320}}
    >
      <option value="">{label}</option>
      {(shoots || []).map((sh) => (
        <option key={sh._id} value={sh._id}>
          {sh.title}
        </option>
      ))}
    </select>
  )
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

  const allList = useMemo(() => (shoots || []).flatMap((s) => s.imgs.map((i) => ({...i, shoot: s._id, title: s.title}))), [shoots])
  const pixels = (ref) => {
    const p = parse(ref)
    return p ? p.w * p.h : 0
  }

  const hashOf = async (ref) => {
    if (!hashes.current.has(ref)) hashes.current.set(ref, dhash(await loadImg(url(ref, 256))))
    return hashes.current.get(ref)
  }

  // Upload once, point every use of the old file(s) at it, then delete the old files nothing uses any more.
  const replace = async (oldRefs, file) => {
    const asset = await client.assets.upload('image', file, {filename: file.name})
    const newRef = asset._id
    for (const oldRef of oldRefs) {
      if (oldRef === newRef) continue
      const docs = await client.fetch('*[references($r)]', {r: oldRef}, {perspective: 'raw'})
      const tx = client.transaction()
      for (const doc of docs) {
        const copy = structuredClone(doc)
        if (swapRefs(copy, oldRef, newRef)) {
          const {_rev, _updatedAt, _createdAt, ...rest} = copy
          tx.createOrReplace(rest)
        }
      }
      await tx.commit()
      hashes.current.delete(oldRef)
      const still = await client.fetch('count(*[references($r)])', {r: oldRef}, {perspective: 'raw'})
      if (still === 0) await client.delete(oldRef).catch(() => null) // Sanity refuses if anything still uses it
    }
    return newRef
  }

  // A photo that isn't on the site yet: add it to a shoot (live; tag people on it afterwards).
  const addTo = async (entry, shootId) => {
    note(entry.name, {status: 'Adding…', options: null, pending: false})
    try {
      const asset = await client.assets.upload('image', entry.file, {filename: entry.file.name})
      const item = {_type: 'image', _key: Math.random().toString(36).slice(2, 12), asset: {_type: 'reference', _ref: asset._id}}
      const ids = [shootId, 'drafts.' + shootId]
      const existing = await client.fetch('*[_id in $ids]._id', {ids}, {perspective: 'raw'})
      const tx = client.transaction()
      for (const id of existing) tx.patch(id, (p) => p.setIfMissing({images: []}).append('images', [item]))
      await tx.commit()
      note(entry.name, {status: `Added to ${shoots.find((x) => x._id === shootId)?.title}. Open that shoot to tag who's in it.`, ref: asset._id, file: null})
    } catch (e) {
      note(entry.name, {status: `Couldn't add: ${e.message || e}`})
    }
    load()
  }

  // Take photos off the site: out of every shoot, the home page, About and Select covers, then delete the files.
  // A shoot left with no photos is deleted too.
  const [selected, setSelected] = useState(() => new Set())
  const [confirmBulk, setConfirmBulk] = useState(false)
  const [removing, setRemoving] = useState(() => new Set())
  const toggleSel = (ref) =>
    setSelected((s0) => {
      const n = new Set(s0)
      n.has(ref) ? n.delete(ref) : n.add(ref)
      return n
    })
  const removeMany = async (refs) => {
    refs = [...new Set(refs)]
    if (!refs.length) return
    setConfirmBulk(false)
    setRemoving(new Set(refs))
    try {
      const gone = new Set(refs)
      const uses = (o) => !!o && typeof o === 'object' && (gone.has(o.asset?._ref) || gone.has(o.image?.asset?._ref))
      const clean = (o) => {
        if (Array.isArray(o)) {
          return o
            .filter((x) => !uses(x))
            .map(clean)
            .filter((x) => !(x && x._type === 'homeRow' && Array.isArray(x.items) && x.items.length === 0))
        }
        if (!o || typeof o !== 'object') return o
        const out = {}
        for (const [k, v] of Object.entries(o)) if (!uses(v)) out[k] = clean(v)
        return out
      }
      const docs = await client.fetch('*[references($refs)]', {refs}, {perspective: 'raw'})
      const tx = client.transaction()
      for (const doc of docs) {
        const {_rev, _updatedAt, _createdAt, ...rest} = clean(doc)
        if (rest._type === 'project' && !(rest.images || []).length) tx.delete(rest._id) // an empty Shoot goes; a person stays
        else tx.createOrReplace(rest)
      }
      if (docs.length) await tx.commit()
      for (const ref of refs) {
        await client.delete(ref).catch(() => null)
        hashes.current.delete(ref)
      }
      setSelected(new Set())
    } catch (e) {
      setLog((l) => [{name: `delete-${Date.now()}`, status: `Couldn't delete: ${e.message || e}`}, ...l])
    }
    setRemoving(new Set())
    load()
  }

  const note = (name, patch) => setLog((l) => l.map((x) => (x.name === name ? {...x, ...patch} : x)))

  // Upload only if the file is bigger than every copy already on the site.
  const upgrade = async (f, bmp, refs, title) => {
    const have = Math.max(...refs.map(pixels))
    if (bmp.width * bmp.height <= have * 1.05) {
      const p = parse(refs.find((r) => pixels(r) === have))
      note(f.name, {status: `Already on your site at ${p.w}×${p.h}, same size or bigger. Nothing uploaded.`, ref: refs[0], options: null, file: null, pending: false})
      return
    }
    note(f.name, {status: 'Replacing…', ref: refs[0], options: null, pending: false})
    await replace(refs, f)
    note(f.name, {
      status: `Replaced with ${bmp.width}×${bmp.height}${title ? ` · ${title}` : ''}${refs.length > 1 ? ` (and ${refs.length - 1} duplicate${refs.length > 2 ? 's' : ''})` : ''}`,
      file: null,
    })
  }

  const handle = async (files) => {
    files = files.filter((f) => f.type.startsWith('image/'))
    if (!files.length) return
    const chosen = target.current
    target.current = null
    setLog((l) => [...files.map((f) => ({name: f.name, status: 'Looking…', preview: URL.createObjectURL(f)})), ...l])

    // Clicked a photo first: that file replaces that photo (if it's bigger).
    if (chosen) {
      const f = files[0]
      try {
        await upgrade(f, await createImageBitmap(f), [chosen])
      } catch (e) {
        note(f.name, {status: `Couldn't replace: ${e.message || e}`})
      }
      return load()
    }

    // Compare against every photo on the site, not just the low-res ones. Nothing is uploaded until we know.
    await Promise.all(allList.map((x) => hashOf(x.ref).catch(() => null)))
    for (const f of files) {
      try {
        const bmp = await createImageBitmap(f)
        const byRatio = new Map()
        const scored = []
        for (const p of allList) {
          const h = hashes.current.get(p.ref)
          if (!h) continue
          const {w, h: ht} = parse(p.ref)
          const key = (w / ht).toFixed(2)
          if (!byRatio.has(key)) byRatio.set(key, cropHashes(bmp, w / ht))
          scored.push({p, d: Math.min(...byRatio.get(key).map((x) => dist(x, h)))})
        }
        scored.sort((a, b) => a.d - b.d)
        const sure = scored.filter((x) => x.d <= 26)
        if (sure.length) {
          // Every copy of this photo on the site (the same picture can sit in more than one shoot).
          const refs = [...new Set(sure.map((x) => x.p.ref))]
          await upgrade(f, bmp, refs, sure[0].p.title)
        } else if (scored[0] && scored[0].d <= 60) {
          note(f.name, {status: 'Not sure which photo this is.', file: f, bmp, options: scored.slice(0, 4).map((x) => x.p), pending: true})
        } else {
          note(f.name, {status: 'Looks new: not on your site yet. Nothing uploaded.', file: f, bmp, options: scored.slice(0, 4).map((x) => x.p), pending: true})
        }
      } catch (e) {
        note(f.name, {status: `Couldn't read this file: ${e.message || e}`})
      }
    }
    load()
  }

  const choose = async (entry, ref) => {
    try {
      // Include any other copies of that same photo on the site, so no duplicate is left behind.
      const h = hashes.current.get(ref)
      const twins = h ? allList.filter((p) => p.ref !== ref && hashes.current.get(p.ref) && dist(hashes.current.get(p.ref), h) <= 20).map((p) => p.ref) : []
      await upgrade(entry.file, entry.bmp || (await createImageBitmap(entry.file)), [...new Set([ref, ...twins])])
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
        <Box paddingBottom={2}>
          <Heading size={2}>Hi-res</Heading>
        </Box>
        <Text muted size={1}>
          Drop photos below, as many as you like, with any file names. Each one is compared with every photo on your site by how it
          looks, before anything is uploaded. If it's a bigger version of a photo you have, it replaces it everywhere it's used (people,
          Selects and home page spot stay) and the old file is deleted. If you already have it at the same size or bigger,
          nothing is uploaded. If it isn't on your site, nothing is uploaded unless you choose a shoot to add it to. Below: photos under{' '}
          {LIMIT}px. Click one to replace just that one, or tick photos to delete them. Changes go live in about a minute.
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
          <Stack space={3}>
            {(() => {
              const waiting = log.filter((x) => x.pending && x.file)
              return waiting.length > 1 ? (
                <Card padding={3} radius={2} tone="caution">
                  <Flex gap={3} align="center" wrap="wrap">
                    <Text size={1}>
                      {waiting.length} photos need a decision. If they're all new photos from one shoot, add them all to:
                    </Text>
                    <ShootSelect shoots={shoots} label="Choose a shoot…" onPick={(id) => waiting.forEach((x) => addTo(x, id))} />
                  </Flex>
                </Card>
              ) : null
            })()}
            {log.map((x) => (
              <Card key={x.name} padding={3} radius={2} border>
                <div style={{display: 'flex', gap: 16, alignItems: 'flex-start'}}>
                  {x.preview && <div style={{flex: 'none', textAlign: 'center'}}>
                    <img src={x.preview} alt="" style={{display: 'block', width: 120, height: 150, objectFit: 'contain', background: 'rgba(127,127,127,.15)', borderRadius: 3}} />
                    <div style={{fontSize: 10, opacity: 0.6, marginTop: 4}}>Your file</div>
                  </div>}
                  {x.ref && !x.pending && (
                    <div style={{flex: 'none', textAlign: 'center'}}>
                      <img src={url(x.ref, 240)} alt="" style={{display: 'block', width: 120, height: 150, objectFit: 'contain', background: 'rgba(127,127,127,.15)', borderRadius: 3}} />
                      <div style={{fontSize: 10, opacity: 0.6, marginTop: 4}}>On your site</div>
                    </div>
                  )}
                  <Stack space={3} flex={1}>
                    <Text size={1} weight="semibold">
                      {x.status}
                    </Text>
                    <Text size={0} muted>
                      {x.name}
                    </Text>
                    {x.pending && x.file && (
                      <>
                        {x.options?.length > 0 && (
                          <Stack space={2}>
                            <Text size={1}>Is it one of these? Click it to swap yours in:</Text>
                            <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
                              {x.options.map((p) => (
                                <button
                                  key={p.ref}
                                  type="button"
                                  onClick={() => choose(x, p.ref)}
                                  title={p.title}
                                  style={{all: 'unset', cursor: 'pointer', width: 96}}
                                >
                                  <img src={url(p.ref, 200)} alt="" style={{display: 'block', width: 96, height: 120, objectFit: 'cover', borderRadius: 3}} />
                                  <div style={{fontSize: 10, opacity: 0.7, marginTop: 3, lineHeight: 1.2, overflow: 'hidden', maxHeight: 24}}>{p.title}</div>
                                </button>
                              ))}
                            </div>
                          </Stack>
                        )}
                        <Flex gap={2} align="center" wrap="wrap">
                          <Text size={1}>Or add it as a new photo to</Text>
                          {[...new Map((x.options || []).map((p) => [p.shoot, p.title])).entries()].slice(0, 2).map(([id, title]) => (
                            <Button key={id} mode="ghost" fontSize={1} padding={2} text={title} onClick={() => addTo(x, id)} />
                          ))}
                          <ShootSelect shoots={shoots} label="another shoot…" onPick={(id) => addTo(x, id)} />
                          <Button mode="bleed" fontSize={1} padding={2} text="Skip" onClick={() => note(x.name, {status: 'Skipped. Nothing uploaded.', options: null, file: null, pending: false})} />
                        </Flex>
                      </>
                    )}
                  </Stack>
                </div>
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
              <Badge tone="caution">{total}</Badge> low-res photo{total === 1 ? '' : 's'}. Tick the ones you don't want on your site to delete them.
            </Text>
            {selected.size > 0 && (
              <Card padding={3} radius={2} tone="critical" shadow={2} style={{position: 'sticky', top: 8, zIndex: 5}}>
                <Flex gap={3} align="center" wrap="wrap">
                  {confirmBulk ? (
                    <>
                      <Text size={1} weight="semibold">
                        Delete {selected.size} photo{selected.size === 1 ? '' : 's'} from your site for good?
                      </Text>
                      <Button tone="critical" text={removing.size ? 'Deleting…' : 'Yes, delete'} disabled={!!removing.size} onClick={() => removeMany([...selected])} />
                      <Button mode="ghost" text="Cancel" onClick={() => setConfirmBulk(false)} />
                    </>
                  ) : (
                    <>
                      <Text size={1} weight="semibold">
                        {selected.size} selected
                      </Text>
                      <Button tone="critical" text={`Delete ${selected.size}`} onClick={() => setConfirmBulk(true)} />
                      <Button mode="ghost" text="Clear" onClick={() => setSelected(new Set())} />
                    </>
                  )}
                </Flex>
              </Card>
            )}
            {low.map((s) => (
              <Stack space={2} key={s._id}>
                <Flex gap={3} align="center">
                  <Text size={1} weight="semibold">
                    {s.title}
                  </Text>
                  <Button
                    mode="bleed"
                    fontSize={1}
                    padding={1}
                    text={s.imgs.every((i) => selected.has(i.ref)) ? 'Unselect all' : 'Select all'}
                    onClick={() =>
                      setSelected((s0) => {
                        const n = new Set(s0)
                        const all = s.imgs.every((i) => n.has(i.ref))
                        s.imgs.forEach((i) => (all ? n.delete(i.ref) : n.add(i.ref)))
                        return n
                      })
                    }
                  />
                </Flex>
                <Grid columns={[3, 5, 8]} gap={2}>
                  {s.imgs.map((i) => {
                    const on = selected.has(i.ref)
                    return (
                      <div
                        key={i._key}
                        style={{
                          position: 'relative',
                          borderRadius: 4,
                          overflow: 'hidden',
                          opacity: removing.has(i.ref) ? 0.35 : 1,
                          outline: on ? '3px solid #e5484d' : 'none',
                          outlineOffset: -3,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => (selected.size ? toggleSel(i.ref) : pickFor(i.ref))}
                          title={selected.size ? 'Select' : 'Click to replace this photo with a bigger file'}
                          style={{all: 'unset', display: 'block', width: '100%', cursor: 'pointer'}}
                        >
                          <img src={url(i.ref, 240)} alt="" loading="lazy" style={{display: 'block', width: '100%', aspectRatio: '4 / 5', objectFit: 'cover'}} />
                        </button>
                        <span style={{position: 'absolute', bottom: 3, left: 3, background: '#fff', color: '#000', fontSize: 10, padding: '1px 4px', borderRadius: 3}}>
                          {parse(i.ref).w}×{parse(i.ref).h}
                        </span>
                        <label
                          title="Select to delete"
                          style={{position: 'absolute', top: 4, right: 4, width: 24, height: 24, borderRadius: 4, background: on ? '#e5484d' : 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer'}}
                        >
                          <input type="checkbox" checked={on} onChange={() => toggleSel(i.ref)} style={{width: 15, height: 15, margin: 0, cursor: 'pointer'}} />
                        </label>
                      </div>
                    )
                  })}
                </Grid>
              </Stack>
            ))}
          </Stack>
        )}
      </Stack>
    </Box>
  )
}
