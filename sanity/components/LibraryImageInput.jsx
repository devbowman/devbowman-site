import {useState} from 'react'
import {Button, Flex, Stack} from '@sanity/ui'
import {SearchIcon} from '@sanity/icons/Search'
import {set, unset} from 'sanity'
import {PhotoPicker} from './PhotoPicker'

// An image field that picks from the photos already in your Shoots and People index (or takes a new upload, as before).
export function LibraryImageInput(props) {
  const {value, onChange} = props
  const [open, setOpen] = useState(false)

  const pick = (p) => {
    // Keep any hotspot already set; the crop belongs to the old photo, so drop it.
    onChange([set({_type: 'reference', _ref: p.ref}, ['asset']), unset(['crop'])])
    setOpen(false)
  }

  return (
    <Stack space={3}>
      <Flex gap={2}>
        <Button
          icon={SearchIcon}
          mode="ghost"
          text={value?.asset ? 'Choose a different photo from your shoots' : 'Choose from your shoots'}
          onClick={() => setOpen(true)}
        />
      </Flex>
      {props.renderDefault(props)}
      <PhotoPicker open={open} onClose={() => setOpen(false)} onPick={pick} current={value?.asset?._ref} />
    </Stack>
  )
}
