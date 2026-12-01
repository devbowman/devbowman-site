import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {Box, Button, Card, Checkbox, Flex, Stack, Text} from '@sanity/ui'
import {useClient, useFormValue} from 'sanity'
import {PhotoPicker} from './PhotoPicker'

const QUERY = `*[_type in ["project", "person"] && !(_id in path("drafts.**")) && references($tag)] | order(_type desc, lower(coalesce(title, name, "")) asc){
  _id, "title": coalesce(title, name), "imgs": images[$tag in tags[]._ref]{_key, "ref": asset._ref}
}`

// On a Select's page: every published photo in it, in the order the site shows them.
// Drag to reorder (saved straight away); tick photos to take them out of the Select.
export function TaggedPhotos() {
  const client = useClient({apiVersion: '2025-10-01'})
  const {projectId, dataset} = client.config()
  const tag = String(useFormValue(['_id']) || '').replace(/^drafts\./, '')
  const [groups, setGroups] = useState(null)
  const [selected, setSelected] = useState(() => new Set())
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const load = useCallback(() => {
    if (!tag) return
    client
      .fetch(QUERY, {tag})
      .then((g) => setGroups(g.filter((p) => p.imgs?.length)))
      .catch(() => setGroups([]))
  }, [client, tag])

  useEffect(() => {
    load()
    const sub = client.listen(`*[_type in ["project", "person"]]`, {}, {visibility: 'query'}).subscribe(() => setTimeout(load, 600))
    return () => sub.unsubscribe()
  }, [client, load])

  const all = useMemo(() => (groups || []).flatMap((p) => p.imgs.map((i) => `${p._id}|${i._key}`)), [groups])

  // One flat list in the site's order: the saved order first, then anything not placed yet.
  const saved = useFormValue(['photoOrder'])
  const [list, setList] = useState([])
  useEffect(() => {
    const items = (groups || []).flatMap((p) => p.imgs.map((i) => ({k: `${p._id}|${i._key}`, id: `${p._id}-${i._key}`, ref: i.ref, title: p.title})))
    const at = new Map((saved || []).map((k, i) => [k, i]))
    setList(
      items
        .map((x, i) => [x, at.has(x.id) ? at.get(x.id) : at.size + i])
        .sort((a, b) => a[1] - b[1])
        .map(([x]) => x),
    )
  }, [groups]) // eslint-disable-line react-hooks/exhaustive-deps

  // Add photos to this Select: ones already uploaded anywhere, or new uploads into a Shoot or person.
  const [adding, setAdding] = useState(false)
  const [homes, setHomes] = useState([])
  const [home, setHome] = useState('')
  const [uploading, setUploading] = useState('')
  const fileInput = useRef(null)
  useEffect(() => {
    if (!adding) return
    client
      .fetch(`*[_type in ["project", "person"] && !(_id in path("drafts.**"))] | order(_type desc, lower(coalesce(title, name, "")) asc){_id, "title": coalesce(title, name), _type}`)
      .then(setHomes)
      .catch(() => {})
  }, [adding, client])
  const ref = () => ({_type: 'reference', _ref: tag, _key: Math.random().toString(36).slice(2, 12)})
  // Apply the same patch to the published document and its draft, if there is one.
  const patchBoth = async (tx, id, fn) => {
    tx.patch(id, fn)
    const draft = await client.fetch(`*[_id == $id][0]._id`, {id: `drafts.${id}`})
    if (draft) tx.patch(draft, fn)
  }
  const addExisting = async (picks) => {
    setAdding(false)
    setNote('Adding…')
    try {
      const tx = client.transaction()
      for (const p of picks) {
        await patchBoth(tx, p.doc, (q) => q.setIfMissing({[`images[_key=="${p.key}"].tags`]: []}).append(`images[_key=="${p.key}"].tags`, [ref()]))
      }
      await tx.commit()
      setNote(`Added ${picks.length} photo${picks.length === 1 ? '' : 's'} to the end. Drag them where you want them.`)
      load()
    } catch (e) {
      setNote(`Couldn't add: ${e.message}`)
    }
  }
  const uploadNew = async (files) => {
    files = [...files].filter((f) => f.type.startsWith('image/'))
    if (!files.length || !home) return
    try {
      const items = []
      for (const [n, f] of files.entries()) {
        setUploading(`Uploading ${n + 1} of ${files.length}…`)
        const asset = await client.assets.upload('image', f, {filename: f.name})
        items.push({_type: 'image', _key: Math.random().toString(36).slice(2, 12), asset: {_type: 'reference', _ref: asset._id}, tags: [ref()]})
      }
      const tx = client.transaction()
      await patchBoth(tx, home, (q) => q.setIfMissing({images: []}).append('images', items))
      await tx.commit()
      const where = homes.find((h) => h._id === home)?.title
      setUploading('')
      setAdding(false)
      setNote(`Uploaded ${items.length} photo${items.length === 1 ? '' : 's'} into ${where} and added them here. Tag who's in them there.`)
      load()
    } catch (e) {
      setUploading(`Couldn't upload: ${e.message}`)
    }
  }

  const dragFrom = useRef(null)
  const [over, setOver] = useState(null)
  const [saving, setSaving] = useState('')
  const saveOrder = async (next) => {
    setSaving('Saving order…')
    try {
      const order = next.map((x) => x.id)
      const tx = client.transaction()
      tx.patch(tag, (p) => p.set({photoOrder: order}))
      const draft = await client.fetch(`*[_id == $id][0]._id`, {id: `drafts.${tag}`})
      if (draft) tx.patch(draft, (p) => p.set({photoOrder: order}))
      await tx.commit()
      setSaving('Order saved. The site updates within a minute.')
    } catch (e) {
      setSaving(`Couldn't save the order: ${e.message}`)
    }
  }
  const move = (from, to) => {
    if (from == null || to == null || from === to) return
    const next = [...list]
    const [x] = next.splice(from, 1)
    next.splice(to, 0, x)
    setList(next)
    saveOrder(next)
  }
  const thumb = (ref) => {
    const m = /^image-([a-zA-Z0-9]+)-(\d+x\d+)-(\w+)$/.exec(ref || '')
    return m ? `https://cdn.sanity.io/images/${projectId}/${dataset}/${m[1]}-${m[2]}.${m[3]}?w=200&h=250&fit=crop&auto=format` : null
  }
  const toggle = (k) =>
    setSelected((s) => {
      const n = new Set(s)
      n.has(k) ? n.delete(k) : n.add(k)
      return n
    })

  const remove = async () => {
    if (!selected.size) return
    setBusy(true)
    setNote('')
    try {
      const byProject = {}
      for (const k of selected) {
        const [id, key] = k.split('|')
        ;(byProject[id] ||= []).push(key)
      }
      const ids = Object.keys(byProject)
      const drafts = new Set(await client.fetch(`*[_id in $ids]._id`, {ids: ids.map((i) => `drafts.${i}`)}))
      const tx = client.transaction()
      for (const id of ids) {
        const paths = byProject[id].map((key) => `images[_key=="${key}"].tags[_ref=="${tag}"]`)
        tx.patch(id, (p) => p.unset(paths))
        if (drafts.has(`drafts.${id}`)) tx.patch(`drafts.${id}`, (p) => p.unset(paths))
      }
      await tx.commit({autoGenerateArrayKeys: true})
      setNote(`Removed this tag from ${selected.size} photo${selected.size === 1 ? '' : 's'}. The site updates within a minute.`)
      setSelected(new Set())
      load()
    } catch (e) {
      setNote(`Couldn't remove the tag: ${e.message}`)
    } finally {
      setBusy(false)
    }
  }

  if (!tag) return null
  if (!groups) return <Text size={1} muted>Loading photos…</Text>

  return (
    <Stack space={4}>
      <Flex align="center" justify="space-between" wrap="wrap" gap={2}>
        <Text size={1} weight="medium">
          {all.length} photo{all.length === 1 ? '' : 's'} · {selected.size} selected
        </Text>
        <Flex gap={2}>
          <Button fontSize={1} tone="primary" mode="ghost" text="Add photos" onClick={() => setAdding(true)} />
          <Button
            mode="bleed"
            fontSize={1}
            padding={2}
            text={selected.size === all.length ? 'Clear selection' : 'Select all'}
            onClick={() => setSelected(selected.size === all.length ? new Set() : new Set(all))}
          />
          <Button
            fontSize={1}
            tone="critical"
            text={`Take selected out of this Select`}
            disabled={busy || !selected.size}
            onClick={remove}
          />
        </Flex>
      </Flex>
      {note && (
        <Text size={1} muted>
          {note}
        </Text>
      )}
      <PhotoPicker
        open={adding}
        onClose={() => setAdding(false)}
        multiple
        header="Add photos to this Select"
        action="Add"
        isMarked={(p) => p.tagIds.includes(tag)}
        onPick={addExisting}
        footer={
          <Flex gap={2} align="center" wrap="wrap">
            <Text size={1}>Or upload new ones into</Text>
            <select value={home} onChange={(e) => setHome(e.currentTarget.value)} style={{font: 'inherit', fontSize: 13, padding: '4px 6px', maxWidth: 260}}>
              <option value="">choose a Shoot or person…</option>
              {homes.map((h) => (
                <option key={h._id} value={h._id}>
                  {h._type === 'person' ? `${h.title} (People index)` : h.title}
                </option>
              ))}
            </select>
            <Button fontSize={1} mode="ghost" text="Choose files" disabled={!home || !!uploading} onClick={() => fileInput.current?.click()} />
            <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(e) => uploadNew(e.currentTarget.files)} />
            {uploading && <Text size={1} muted>{uploading}</Text>}
          </Flex>
        }
      />
      {!groups.length && (
        <Text size={1} muted>
          No published photos are in this Select yet, so it's hidden on the site. Use Add photos to put some in.
        </Text>
      )}
      <Text size={1} muted>
        Drag photos to set the order they appear in on the site. Greyed-out photos in Add photos are already here. {saving}
      </Text>
      <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 8}}>
        {list.map((x, idx) => {
          const on = selected.has(x.k)
          const src = thumb(x.ref)
          return (
            <div
              key={x.k}
              draggable
              onDragStart={(e) => {
                dragFrom.current = idx
                e.dataTransfer.effectAllowed = 'move'
              }}
              onDragOver={(e) => {
                e.preventDefault()
                if (over !== idx) setOver(idx)
              }}
              onDragLeave={() => setOver((o) => (o === idx ? null : o))}
              onDrop={(e) => {
                e.preventDefault()
                setOver(null)
                move(dragFrom.current, idx)
                dragFrom.current = null
              }}
              onDragEnd={() => setOver(null)}
              title={x.title}
              style={{cursor: 'grab', outline: over === idx ? '2px solid var(--card-focus-ring-color, #2276fc)' : 'none', borderRadius: 4}}
            >
              <Card radius={2} border tone={on ? 'critical' : 'default'} style={{overflow: 'hidden', position: 'relative'}}>
                {src ? (
                  <img src={src} alt="" draggable={false} style={{display: 'block', width: '100%', aspectRatio: '4 / 5', objectFit: 'cover', opacity: on ? 0.6 : 1}} />
                ) : (
                  <Box style={{aspectRatio: '4 / 5'}} />
                )}
                <Box style={{position: 'absolute', top: 6, left: 6}}>
                  <Checkbox checked={on} onChange={() => toggle(x.k)} aria-label="Select photo" />
                </Box>
                <span style={{position: 'absolute', top: 6, right: 6, background: 'rgba(0,0,0,.55)', color: '#fff', fontSize: 10, padding: '1px 5px', borderRadius: 8}}>
                  {idx + 1}
                </span>
              </Card>
              <div style={{fontSize: 10, opacity: 0.65, marginTop: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>{x.title}</div>
            </div>
          )
        })}
      </div>
    </Stack>
  )
}
