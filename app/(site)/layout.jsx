import './site.css'

export default function SiteLayout({children}) {
  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      {/* Geist stands in until the Plaid S files are in public/fonts; Inter is for the ONE HOUR PHOTO side. */}
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Geist:wght@400&family=Geist+Mono:wght@400&family=Inter:wght@400;500&display=swap"
      />
      {children}
    </>
  )
}
