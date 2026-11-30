# dev.pictures

Dev Bowman's portfolio. Next.js site with an embedded Sanity Studio.

## Sections

The pill at the top slides between two sides:

- **Dev Bowman** (design by Ryan): a collage home page, **People**, **Collections** and **About**.
  - **Home**: the rows in *Site settings → Home page*. Each row holds one or two photos with a size and position. Leave it empty and the newest photos are laid out automatically.
  - **People**: everyone tagged on a photo (the *People* field on each image), A to Z. Add or rename people under *People* in the Studio; each can have a hover color.
  - **Collections**: the Studio's *Collections* (formerly Tags), in their order, each with an intro, optional cover and hover color.
  - Clicking the pink flower beside the current page switches pink mode on and off (remembered per visitor). The cursor leaves Ryan's sparkle trail.
  - **About**: bio, email and links from *Site settings*; the photos fade between *About photos*.
- **ONE HOUR PHOTO**: pulled automatically from https://www.onehour.photo/feed, refreshed every few hours. Nothing to update by hand.

Shareable addresses: `dev.pictures/catherine-cohen`, `dev.pictures/parties`, `dev.pictures/people`, `dev.pictures/about`, `dev.pictures/ohp`.

## Publishing many things at once

In the Studio, open **Publish** in the top bar. It lists every project, person, collection and setting with unpublished changes; tick what should go live (or Select all) and press Publish.

## Adding work

Go to `https://dev.pictures/studio`, create a Project (it's just a folder for uploads), drag images in, and on each photo set *People*, *Collections* and an optional *Caption* (e.g. film stock and date). Publish. The site picks it up within about a minute.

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
