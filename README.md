# dev.pictures

Dev Bowman's portfolio. Next.js site with an embedded Sanity Studio.

## Sections

The pill at the top slides between two sides:

- **Dev Bowman** (design by Ryan): a collage home page, **About**, **Selects** and **People index**.
  - **Home**: the rows in *Site settings → Home page*. Each row holds one or two photos with a size and position; *Choose from your shoots* picks any photo you've already uploaded (search by person, shoot or Select), or drop in a new one. Leave it empty and the newest photos are laid out automatically.
  - **Selects**: the Studio's *Selects*, in their order, each with an intro, optional cover and hover color.
  - **People index**: everyone tagged on a photo (the *People* field on each image), A to Z. Add or rename people under *People index* in the Studio. Each name gets a hover color from the palette (picked from the name); click a swatch in the Studio to choose one yourself.
  - Clicking the pink flower beside the current page switches pink mode on and off (remembered per visitor). The cursor leaves Ryan's sparkle trail. Ryan's orange-and-pink sweep plays when you move between sections (Home, About, Selects, People index), not when clicking between names or Selects within one.
  - **About**: bio, email and links from *Site settings*; the photos fade between *About photos*.
- **ONE HOUR PHOTO**: pulled automatically from https://www.onehour.photo/feed, refreshed every few hours. Nothing to update by hand.

Shareable addresses: `dev.pictures/catherine-cohen`, `dev.pictures/parties`, `dev.pictures/selects`, `dev.pictures/people`, `dev.pictures/about`, `dev.pictures/ohp`.

## Publishing many things at once

In the Studio, open **Publish** in the top bar. It lists every shoot, person, Select and setting with unpublished changes; tick what should go live (or Select all) and press Publish. A shoot with no photos left is deleted instead.

## Swapping in hi-res originals

In the Studio, open **Hi-res** in the top bar and drop photos in (any number, any file names). Each is compared with every photo on the site by how it looks before anything is uploaded: a bigger version replaces the old one everywhere it is used (keeping people, Selects and home page spot) and the old file is deleted; a copy you already have at the same size or bigger is skipped; a photo not on the site is skipped unless you pick a shoot to add it to. Below the drop zone it lists every photo under 2000px; click one to replace just that one.

## Adding work

The Studio has two places for photos:

- **Shoots** are projects, e.g. "Kara Young for Interview Magazine". Tag each photo with its *Selects* (Editorial, Events, Bridal, Portraits). Tag *People* too and the photo also shows on their page.
- **People index** has one page per person: their name, hover color, and their own photos (anything that isn't part of a Shoot). These can be tagged with Selects too, e.g. Portraits. Each photo can say who it was *For* (e.g. "Interview Magazine"), shown as "Ashley Gill for Interview Magazine" when opened. A person's page on the site shows their own photos first, then Shoot photos they're tagged in.

Publish when done. The site picks it up within about a minute.

## Fonts

The design uses Plaid S and Plaid S Mono. Put the licensed web font files in `public/fonts/` as `plaid-s.woff2` and `plaid-s-mono.woff2` (or `.otf`). Until they're there, Geist stands in.

## Running locally

```
npm install
npm run dev
```

Then open http://localhost:3000 (and http://localhost:3000/studio).

## Config

- Sanity project `tf3i75mr`, dataset `production` (see `sanity/env.js`).
- Colors and fonts: the top of `app/(site)/site.css`. Collage sizes and auto-layout patterns: `lib/layout.js`.
- Offline builds: `SANITY_FIXTURE=data.json npm run build` uses a saved copy of the Sanity query result.
- Feed parsing: `lib/ohp.js`.
