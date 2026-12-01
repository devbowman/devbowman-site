import {useCallback, useEffect, useMemo, useState} from 'react'
import {Badge, Box, Button, Card, Checkbox, Flex, Heading, Stack, Text} from '@sanity/ui'
import {useClient} from 'sanity'

// A Studio page listing every unpublished change, so many can go live at once.
// A shoot whose draft has no photos left (e.g. merged into another) is deleted instead of published.
const QUERY = `*[_id in path("drafts.**") && _type in ["project", "person", "category", "siteSettings", "ohpCover"]]{
  _id, _type, _updatedAt,
  "label": coalesce(title, name, postTitle, select(_type == "siteSettings" => "Site settings", "Untitled")),
  "thumb": coalesce(images[0].asset->url, cover.asset->url, image.asset->url),
  "count": count(images),
  "empty": _type == "project" && count(coalesce(images, [])) == 0,
  "isNew": !defined(*[_id == string::split(^._id, "drafts.")[1]][0]._id)
} | order(_type asc, label asc)`

const TYPES = {project: 'Shoot', person: 'Person', category: 'Select', siteSettings: 'Settings', ohpCover: 'ONE HOUR PHOTO'}

export function BulkPublish() {
  const client = useClient({apiVersion: '2025-10-01'})
  const [drafts, setDrafts] = useState(null)
  const [picked, setPicked] = useState(() => new Set())
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const load = useCallback(() => client.fetch(QUERY).then(setDrafts).catch((e) => setNote(String(e.message || e))), [client])
  useEffect(() => {
    load()
  }, [load])

  const ids = useMemo(() => (drafts || []).map((d) => d._id), [drafts])
  const allOn = ids.length > 0 && ids.every((id) => picked.has(id))
  const toggle = (id) =>
    setPicked((s) => {
      const n = new Set(s)
      n.has(id) ? n.delete(id) : n.add(id)
      return n
    })

  const empty = useMemo(() => new Set((drafts || []).filter((d) => d.empty).map((d) => d._id)), [drafts])
  const actionFor = (draftId) => {
    const publishedId = draftId.replace(/^drafts\./, '')
    return empty.has(draftId)
      ? {actionType: 'sanity.action.document.delete', publishedId, includeDrafts: [draftId]}
      : {actionType: 'sanity.action.document.publish', draftId, publishedId}
  }

  const publish = async () => {
    const list = ids.filter((id) => picked.has(id))
    if (!list.length) return
    setBusy(true)
    setNote('')
    let done = 0
    let failed = 0
    // In batches, so one problem doesn't hold up the rest.
    for (let i = 0; i < list.length; i += 20) {
      const batch = list.slice(i, i + 20)
      try {
        await client.action(batch.map(actionFor))
        done += batch.length
      } catch (e) {
        // Try that batch one by one to find the one that won't go.
        for (const draftId of batch) {
          try {
            await client.action(actionFor(draftId))
            done++
          } catch {
            failed++
          }
        }
      }
      setNote(`Publishing… ${done} of ${list.length}`)
    }
    setBusy(false)
    setPicked(new Set())
    setNote(
      failed
        ? `Published ${done}. ${failed} couldn't be published; open those to see what's missing.`
        : `Published ${done}. The site updates in about a minute.`,
    )
    load()
  }

  return (
    <Box padding={4} style={{maxWidth: 900, margin: '0 auto'}}>
      <Stack space={4}>
        <Heading size={2}>Publish</Heading>
        <Text muted size={1}>
          Everything with unpublished changes. Tick what should go live and publish it all at once.
        </Text>
        {drafts === null ? (
          <Text muted>Loading…</Text>
        ) : drafts.length === 0 ? (
          <Card padding={4} radius={2} tone="positive">
            <Text>Everything is published.</Text>
          </Card>
        ) : (
          <>
            <Flex align="center" gap={3} wrap="wrap">
              <Flex as="label" align="center" gap={2} style={{cursor: 'pointer'}}>
                <Checkbox checked={allOn} onChange={() => setPicked(allOn ? new Set() : new Set(ids))} />
                <Text size={1}>Select all ({drafts.length})</Text>
              </Flex>
              <Button
                tone="positive"
                text={busy ? 'Publishing…' : `Publish ${picked.size || ''}`.trim()}
                disabled={busy || !picked.size}
                onClick={publish}
              />
              {note && <Text size={1} muted>{note}</Text>}
            </Flex>
            <Stack space={2}>
              {drafts.map((d) => (
                <Card key={d._id} padding={2} radius={2} border tone={picked.has(d._id) ? 'primary' : 'default'}>
                  <Flex as="label" align="center" gap={3} style={{cursor: 'pointer'}}>
                    <Checkbox checked={picked.has(d._id)} onChange={() => toggle(d._id)} />
                    <Box style={{width: 40, height: 50, background: '#eee', flex: 'none', overflow: 'hidden', borderRadius: 2}}>
                      {d.thumb && (
                        <img src={`${d.thumb}?w=80&h=100&fit=crop&auto=format`} alt="" style={{width: '100%', height: '100%', objectFit: 'cover'}} />
                      )}
                    </Box>
                    <Stack space={2} flex={1}>
                      <Text weight="medium">{d.label}</Text>
                      <Text size={1} muted>
                        {TYPES[d._type] || d._type}
                        {d.count ? ` · ${d.count} photo${d.count === 1 ? '' : 's'}` : ''}
                      </Text>
                    </Stack>
                    {d.empty ? (
                      <Badge tone="critical">Empty · will be deleted</Badge>
                    ) : (
                      <Badge tone={d.isNew ? 'caution' : 'primary'}>{d.isNew ? 'New' : 'Changed'}</Badge>
                    )}
                  </Flex>
                </Card>
              ))}
            </Stack>
          </>
        )}
      </Stack>
    </Box>
  )
}
