import {useEffect, useMemo, useState} from 'react'
import {Box, Button, Card, Dialog, Flex, Grid, Stack, Text, TextInput} from '@sanity/ui'
import {SearchIcon} from '@sanity/icons/Search'
import {set, unset, useClient} from 'sanity'

// Every photo in every Shoot, then every person's own photos, with who's in it.
const QUERY = `*[_type in ["project", "person"] && !(_id in path("drafts.**")) && count(images) > 0] | order(_type desc, coalesce(orderRank, name, "") asc){
  _id, "title": coalesce(title, name),
  "imgs": images[defined(asset)]{_key, "ref": asset._ref, "people": people[]->name, "selects": tags[]->title, caption}
}`

const thumbUrl = (projectId, dataset, ref, w = 240) => {
  const m = /^image-([a-zA-Z0-9]+)-(\d+)x(\d+)-(\w+)$/.exec(ref || '')
  return m ? `https://cdn.sanity.io/images/${projectId}/${dataset}/${m[1]}-${m[2]}x${m[3]}.${m[4]}?w=${w}&auto=format` : null
}
const widthOf = (ref) => Number(/-(\d+)x\d+-\w+$/.exec(ref || '')?.[1] || 0)

// An image field that picks from the photos already in your shoots (or takes a new upload, as before).
export function LibraryImageInput(props) {
  const {value, onChange} = props
  const client = useClient({apiVersion: '2025-10-01'})
  const {projectId, dataset} = client.config()
  const [open, setOpen] = useState(false)
  const [shoots, setShoots] = useState(null)
  const [q, setQ] = useState('')

  useEffect(() => {
    if (open && !shoots) client.fetch(QUERY).then(setShoots).catch(() => setShoots([]))
  }, [open, shoots, client])

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    if (!shoots) return []
    return shoots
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

  const pick = (ref) => {
    // Keep any hotspot already set; the crop belongs to the old photo, so drop it.
    onChange([set({_type: 'reference', _ref: ref}, ['asset']), unset(['crop'])])
    setOpen(false)
  }

  return (
    <Stack space={3}>
      <Flex gap={2}>
        <Button icon={SearchIcon} mode="ghost" text={value?.asset ? 'Choose a different photo from your shoots' : 'Choose from your shoots'} onClick={() => setOpen(true)} />
      </Flex>
      {props.renderDefault(props)}
      {open && (
        <Dialog id="library" header="Your photos" width={4} onClose={() => setOpen(false)} zOffset={1000}>
          <Box padding={4}>
            <Stack space={4}>
              <TextInput
                icon={SearchIcon}
                placeholder="Search by person, shoot, Select or caption"
                value={q}
                onChange={(e) => setQ(e.currentTarget.value)}
                autoFocus
              />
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
                    <Grid columns={[3, 4, 6]} gap={2}>
                      {s.imgs.map((i) => (
                        <Card
                          key={i._key}
                          as="button"
                          type="button"
                          radius={2}
                          tone={value?.asset?._ref === i.ref ? 'primary' : 'default'}
                          border={value?.asset?._ref === i.ref}
                          onClick={() => pick(i.ref)}
                          style={{padding: 0, cursor: 'pointer', overflow: 'hidden', position: 'relative'}}
                          title={[...(i.people || []), i.caption].filter(Boolean).join(' · ')}
                        >
                          <img
                            src={thumbUrl(projectId, dataset, i.ref)}
                            alt=""
                            loading="lazy"
                            style={{display: 'block', width: '100%', aspectRatio: '4 / 5', objectFit: 'cover'}}
                          />
                          {widthOf(i.ref) < 2000 && (
                            <span
                              style={{position: 'absolute', top: 4, left: 4, background: '#fff', color: '#c00', fontSize: 10, padding: '1px 4px', borderRadius: 3}}
                            >
                              low-res
                            </span>
                          )}
                        </Card>
                      ))}
                    </Grid>
                  </Stack>
                ))
              )}
            </Stack>
          </Box>
        </Dialog>
      )}
    </Stack>
  )
}
