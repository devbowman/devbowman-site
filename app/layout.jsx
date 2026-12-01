import {client} from '../lib/sanity'

const base = {
  metadataBase: new URL('https://dev.pictures'),
  title: 'Dev Bowman',
  description: 'Dev Bowman, film photographer based in Brooklyn, and the creator of ONE HOUR PHOTO.',
  alternates: {canonical: '/'},
  openGraph: {title: 'Dev Bowman', siteName: 'Dev Bowman', type: 'website', url: 'https://dev.pictures'},
}

// The favicon and the link preview (sharing image and line) come from Site settings in the Studio.
export async function generateMetadata() {
  let s = null
  if (!process.env.SANITY_FIXTURE) try {
    s = await client.fetch(`*[_id == "siteSettings"][0]{
      "favicon": favicon.asset->url,
      "share": shareImage{"url": asset->url, hotspot},
      shareText,
      shareTitle
    }`)
  } catch {}
  const url = s?.favicon
  const sized = (n) => `${url}?w=${n}&h=${n}&fit=crop&auto=format`
  // 1200 × 630 is the shape iMessage, Instagram DMs, Slack and X use; the hotspot stays in frame.
  const share = s?.share?.url
    ? `${s.share.url}?w=1200&h=630&fit=crop&auto=format&q=85${
        s.share.hotspot ? `&crop=focalpoint&fp-x=${s.share.hotspot.x}&fp-y=${s.share.hotspot.y}` : ''
      }`
    : null
  const description = s?.shareText || base.description
  const shareTitle = s?.shareTitle || 'Dev Bowman' // the bold line in link previews (all iMessage shows besides the picture)
  return {
    ...base,
    description,
    openGraph: {...base.openGraph, title: shareTitle, description, ...(share ? {images: [{url: share, width: 1200, height: 630, alt: 'Dev Bowman'}]} : {})},
    twitter: share ? {card: 'summary_large_image', title: shareTitle, images: [share]} : {card: 'summary', title: shareTitle},
    icons: url
      ? {icon: [{url: sized(32), sizes: '32x32'}, {url: sized(192), sizes: '192x192'}], apple: sized(180)}
      : {icon: '/favicon.svg'},
  }
}

export default function RootLayout({children}) {
  return (
    <html lang="en">
      <body>
        {/* Visitors on the old address (devbowman.co) are sent to dev.pictures. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `if(/(^|\\.)devbowman\\.co$/.test(location.hostname))location.replace('https://dev.pictures/'+location.hash)`,
          }}
        />
        {children}
      </body>
    </html>
  )
}
