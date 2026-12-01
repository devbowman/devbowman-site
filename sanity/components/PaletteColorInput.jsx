import {Box, Button, Flex, Stack, Text, TextInput} from '@sanity/ui'
import {set, unset} from 'sanity'

// Same list as lib/sanity.js PALETTE.
const SWATCHES = [
  ['#3E68CA', 'True blue'],
  ['#ED4229', 'Ketchup'],
  ['#EFB73A', 'Mustard'],
  ['#63D7BC', 'Aqua'],
  ['#00320D', 'Moss'],
  ['#A5CEF9', 'Ruddy blue'],
  ['#502F06', 'Chocolate'],
  ['#FECDE3', 'Pink'],
  ['#FD3E95', 'Pinker'],
]

// Click a swatch, type any hex, or clear it to let the site pick one from the palette.
export function PaletteColorInput({value, onChange, elementProps}) {
  const pick = (hex) => onChange(hex ? set(hex) : unset())
  return (
    <Stack space={3}>
      <Flex gap={2} wrap="wrap" align="center">
        {SWATCHES.map(([hex, name]) => {
          const on = (value || '').toUpperCase() === hex
          return (
            <button
              key={hex}
              type="button"
              title={`${name} ${hex}`}
              onClick={() => pick(on ? null : hex)}
              style={{
                width: 30,
                height: 30,
                borderRadius: 15,
                background: hex,
                cursor: 'pointer',
                border: on ? '3px solid var(--card-fg-color, #000)' : '1px solid rgba(127,127,127,.4)',
                boxShadow: on ? '0 0 0 2px var(--card-bg-color, #fff) inset' : 'none',
              }}
            />
          )
        })}
        {value && <Button mode="bleed" fontSize={1} padding={2} text="Pick for me" onClick={() => pick(null)} />}
      </Flex>
      <Flex gap={2} align="center">
        <Box style={{width: 120}}>
          <TextInput {...elementProps} value={value || ''} placeholder="#3E68CA" onChange={(e) => pick(e.currentTarget.value.trim())} />
        </Box>
        <Text size={1} muted>
          {value ? 'Or type any color.' : 'Empty: the site picks one of these for this name.'}
        </Text>
      </Flex>
    </Stack>
  )
}
