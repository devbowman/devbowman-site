import {useEffect, useMemo, useState} from 'react'
import {Box, Button, Dialog, Flex, Stack, Text, TextInput} from '@sanity/ui'
import {SearchIcon} from '@sanity/icons/Search'
import {useClient} from 'sanity'

// Every photo in every Shoot, then every person's own photos.
const QUERY = `*[_type in ["project", "person"] && !(_id in path("drafts.**")) && count(images) > 0] | order(_type desc, lower(coalesce(title, name, "")) asc){
  _id, _type, "title": coalesce(title, name),
  "imgs": images[defined(asset)]{_key, "ref": asset._ref, "people": people[]->name, "selects": tags[]->title, "tagIds": tags[]._ref, caption}
}`

export const thumbUrl = (projectId, dataset, ref, w = 200) => {
  const m = /^image-([a-zA-Z0-9]+)-(\d+)x(\d+)-(\w+)$/.exec(ref || '')
  return m ? `https://cdn.sanity.io/images/${projectId}/${dataset}/${m[1]}-${m[2]}x${m[3]}.${m[4]}?w=${w}&h=${Math.round(w * 1.25)}&fit=crop&auto=format` : null
}
const widthOf = (ref) => Number(/-(\d+)x\d+-\w+$/.exec(ref || '')?.[1] || 0)

// A dialog of small thumbnails, grouped by Shoot / person, with search.
// Single: onPick(photo) on click. Multiple: tick photos, then onPick([photos]).
// A photo is {doc, docType, title, key, ref, tagIds}. `isMarked(photo)` greys out ones that can't be picked (e.g. already in).
export function PhotoPicker({open, onClose, onPick, multiple = false, current, isMarked, header = 'Your photos', action = 'Add', footer}) {
  const client = useClient({apiVersion: '2025-10-01'})
  const {projectId, dataset} = client.config()
  const [shoots, setShoots] = useState(null)
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState(() => new Map())

  useEffect(() => {
    if (!open) return
    setPicked(new Map())
    client.fetch(QUERY).then(setShoots).catch(() => setShoots([]))
  }, [open, client])

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    return (shoots || [])
      .map((s) => ({
        ...s,
        imgs: s.imgs.filter((i) => {
          if (!words.length) return true
          const hay = [s.title, ...(i.people || []), ...(i.selects || []), i.caption].filter(Boolean).join(' ').toLowerCase()
          return words.every((w) => hay.includes(w))
        }),
      }))
      .filter((s) => s.imgs.length)
  }, [shoots, q])

  if (!open) return null
  const photoOf = (s, i) => ({doc: s._id, docType: s._type, title: s.title, key: i._key, ref: i.ref, tagIds: i.tagIds || []})
  const click = (s, i) => {
    const p = photoOf(s, i)
    if (isMarked?.(p)) return
    if (!multiple) return onPick(p)
    setPicked((m) => {
      const n = new Map(m)
      const k = `${p.doc}|${p.key}`
      n.has(k) ? n.delete(k) : n.set(k, p)
      return n
    })
  }

  return (
    <Dialog
      id="photo-picker"
      header={header}
      width={4}
      onClose={onClose}
      zOffset={1000}
      footer={
        multiple || footer ? (
          <Box padding={3}>
            <Flex gap={3} align="center" justify="space-between" wrap="wrap">
              <Box flex={1}>{footer}</Box>
              {multiple && (
                <Button
                  tone="primary"
                  text={picked.size ? `${action} ${picked.size} photo${picked.size === 1 ? '' : 's'}` : `Tick photos to ${action.toLowerCase()}`}
                  disabled={!picked.size}
                  onClick={() => onPick([...picked.values()])}
                />
              )}
            </Flex>
          </Box>
        ) : null
      }
    >
      <Box padding={4}>
        <Stack space={4}>
          <TextInput icon={SearchIcon} placeholder="Search by person, shoot, Select or caption" value={q} onChange={(e) => setQ(e.currentTarget.value)} autoFocus />
          {shoots === null ? (
            <Text muted>Loading…</Text>
          ) : shown.length === 0 ? (
            <Text muted>Nothing matches.</Text>
          ) : (
            shown.map((s) => (
              <Stack space={2} key={s._id}>
                <Text size={1} weight="semibold">
                  {s.title}
                </Text>
                <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(92px, 1fr))', gap: 6}}>
                  {s.imgs.map((i) => {
                    const p = photoOf(s, i)
                    const marked = isMarked?.(p)
                    const on = picked.has(`${p.doc}|${p.key}`) || current === i.ref
                    return (
                      <button
                        key={i._key}
                        type="button"
                        onClick={() => click(s, i)}
                        title={[...(i.people || []), i.caption].filter(Boolean).join(' · ')}
                        style={{
                          all: 'unset',
                          position: 'relative',
                          cursor: marked ? 'default' : 'pointer',
                          borderRadius: 4,
                          overflow: 'hidden',
                          outline: on ? '3px solid #2276fc' : 'none',
                          outlineOffset: -3,
                          opacity: marked ? 0.35 : 1,
                        }}
                      >
                        <img
                          src={thumbUrl(projectId, dataset, i.ref)}
                          alt=""
                          loading="lazy"
                          style={{display: 'block', width: '100%', aspectRatio: '4 / 5', objectFit: 'cover', background: 'rgba(127,127,127,.15)'}}
                        />
                        {widthOf(i.ref) < 2000 && (
                          <span style={{position: 'absolute', bottom: 3, left: 3, background: '#fff', color: '#c00', fontSize: 9, padding: '0 3px', borderRadius: 3}}>
                            low-res
                          </span>
                        )}
                        {multiple && on && (
                          <span style={{position: 'absolute', top: 4, right: 4, width: 18, height: 18, borderRadius: 9, background: '#2276fc', color: '#fff', fontSize: 12, lineHeight: '18px', textAlign: 'center'}}>
                            ✓
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </Stack>
            ))
          )}
        </Stack>
      </Box>
    </Dialog>
  )
}
