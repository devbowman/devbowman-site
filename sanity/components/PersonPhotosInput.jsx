import {useEffect, useState} from 'react'
import {Badge, Button, Card, Flex, Grid, Stack, Text} from '@sanity/ui'
import {useClient, useFormValue} from 'sanity'
import {ImagesWithBulkTags} from './ImagesWithBulkTags'

const QUERY = `*[_type == "project" && !(_id in path("drafts.**")) && references($id)]{
  _id, title, "imgs": images[references($id)]{_key, "ref": asset._ref, "same": asset->metadata.blurHash}
}`

// A person's own photos, then the Shoot photos they're tagged in (which also show on their page),
// with copies of the same picture flagged and a way to take a Shoot photo off their page.
export function PersonPhotosInput(props) {
  const client = useClient({apiVersion: '2025-10-01'})
  const {projectId, dataset} = client.config()
  const id = String(useFormValue(['_id']) || '').replace(/^drafts\./, '')
  const own = props.value || []
  const [shoots, setShoots] = useState(null)
  const [ownSame, setOwnSame] = useState(new Set())
  const [busy, setBusy] = useState(null)

  const load = () => id && client.fetch(QUERY, {id}).then(setShoots).catch(() => setShoots([]))
  useEffect(() => {
    load()
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  const refs = own.map((i) => i?.asset?._ref).filter(Boolean)
  useEffect(() => {
    if (!refs.length) return setOwnSame(new Set())
    client
      .fetch('*[_id in $refs].metadata.blurHash', {refs})
      .then((b) => setOwnSame(new Set(b.filter(Boolean))))
      .catch(() => {})
  }, [refs.join(',')]) // eslint-disable-line react-hooks/exhaustive-deps

  const url = (ref) => {
    const m = /^image-([a-zA-Z0-9]+)-(\d+x\d+)-(\w+)$/.exec(ref || '')
    return m && `https://cdn.sanity.io/images/${projectId}/${dataset}/${m[1]}-${m[2]}.${m[3]}?w=240&auto=format`
  }

  // Untag this person on a Shoot photo (the photo stays in its Shoot).
  const untag = async (shootId, key) => {
    setBusy(key)
    try {
      await client
        .patch(shootId)
        .unset([`images[_key=="${key}"].people[_ref=="${id}"]`])
        .commit()
      await load()
    } finally {
      setBusy(null)
    }
  }

  const tagged = (shoots || []).flatMap((s) => s.imgs.map((i) => ({...i, shoot: s._id, title: s.title})))

  return (
    <Stack space={4}>
      <ImagesWithBulkTags {...props} />
      {tagged.length > 0 && (
        <Card padding={3} radius={2} border>
          <Stack space={3}>
            <Text size={1} weight="semibold">
              Also on their page, from Shoots they’re tagged in ({tagged.length})
            </Text>
            <Text size={1} muted>
              These show after the photos above. A red “Also above” means you uploaded the same picture here too; the site only shows it
              once, but you can take it off this page by removing the tag (it stays in its Shoot).
            </Text>
            <Grid columns={[3, 4, 6]} gap={2}>
              {tagged.map((i) => (
                <Stack key={i._key} space={1}>
                  <div style={{position: 'relative'}}>
                    <img src={url(i.ref)} alt="" style={{display: 'block', width: '100%', aspectRatio: '4 / 5', objectFit: 'cover', borderRadius: 3}} />
                    {i.same && ownSame.has(i.same) && (
                      <span style={{position: 'absolute', top: 4, left: 4}}>
                        <Badge tone="critical">Also above</Badge>
                      </span>
                    )}
                  </div>
                  <Text size={0} muted textOverflow="ellipsis">
                    {i.title}
                  </Text>
                  <Button
                    mode="ghost"
                    fontSize={0}
                    padding={2}
                    text={busy === i._key ? 'Removing…' : 'Remove from this page'}
                    disabled={!!busy || props.readOnly}
                    onClick={() => untag(i.shoot, i._key)}
                  />
                </Stack>
              ))}
            </Grid>
          </Stack>
        </Card>
      )}
    </Stack>
  )
}
