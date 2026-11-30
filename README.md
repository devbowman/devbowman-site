# dev.pictures

Dev Bowman's portfolio. Next.js site with an embedded Sanity Studio.

## Sections

The pill at the top slides between two sides:

- **Dev Bowman** (design by Ryan): a collage home page, **About**, **Selects** and **People index**.
  - **Home**: the rows in *Site settings → Home page*. Each row holds one or two photos with a size and position; *Choose from your shoots* picks any photo you've already uploaded (search by person, shoot or Select), or drop in a new one. Leave it empty and the newest photos are laid out automatically.
  - **Selects**: the Studio's *Selects*, in their order, each with an intro, optional cover and hover color.
  - **People index**: everyone tagged on a photo (the *People* field on each image), A to Z. Add or rename people under *People index* in the Studio; each can have a hover color.
  - Clicking the pink flower beside the current page switches pink mode on and off (remembered per visitor). The cursor leaves Ryan's sparkle trail. Ryan's orange-and-pink sweep plays when you move between sections (Home, About, Selects, People index), not when clicking between names or Selects within one.
  - **About**: bio, email and links from *Site settings*; the photos fade between *About photos*.
- **ONE HOUR PHOTO**: pulled automatically from https://www.onehour.photo/feed, refreshed every few hours. Nothing to update by hand.

Shareable addresses: `dev.pictures/catherine-cohen`, `dev.pictures/parties`, `dev.pictures/selects`, `dev.pictures/people`, `dev.pictures/about`, `dev.pictures/ohp`.

## Publishing many things at once

In the Studio, open **Publish** in the top bar. It lists every shoot, person, Select and setting with unpublished changes; tick what should go live (or Select all) and press Publish. A shoot with no photos left is deleted instead.

## Swapping in hi-res originals

In the Studio, open **Hi-res** in the top bar. It lists every photo under 2000px. Drop the originals in (any number, any file names): each is matched to its low-res copy by how it looks and replaced everywhere it's used, keeping its people, Selects, caption and spot on the home page. If it isn't sure, it shows its best guesses to pick from. You can also click one photo to replace just that one.

## Adding work

Go to `https://dev.pictures/studio`, create a Shoot (a folder for one shoot's photos), drag images in, and on each photo set *People*, *Selects* and an optional *Caption* (e.g. film stock and date). Publish. The site picks it up within about a minute.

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
