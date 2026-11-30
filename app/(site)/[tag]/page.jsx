import Site from '../../../components/Site'
import {getSite} from '../../../lib/sanity'
import {getOHP, buildOHP} from '../../../lib/ohp'

// Shareable addresses: dev.pictures/parties opens that Collection, dev.pictures/catherine-cohen opens that person,
// and /people, /collections, /about open those pages. One page each, made at every build.
export const dynamicParams = false

const SECTIONS = ['people', 'collections', 'about']

function routeFor(site, slug) {
  if (SECTIONS.includes(slug)) return {panel: 'dev', section: slug, item: null}
  if (slug === 'ohp') return {panel: 'ohp', section: 'home', item: null}
  if (site.collections.some((c) => c.slug === slug)) return {panel: 'dev', section: 'collections', item: slug}
  if (site.people.some((p) => p.slug === slug)) return {panel: 'dev', section: 'people', item: slug}
  return null
}

export async function generateStaticParams() {
  const site = await getSite()
  return [...SECTIONS, 'ohp', ...site.collections.map((c) => c.slug), ...site.people.map((p) => p.slug)].map((tag) => ({tag}))
}

export async function generateMetadata({params}) {
  const {tag} = await params
  const site = await getSite()
  const name =
    site.collections.find((c) => c.slug === tag)?.title ||
    site.people.find((p) => p.slug === tag)?.name ||
    {people: 'People', collections: 'Collections', about: 'About', ohp: 'ONE HOUR PHOTO'}[tag]
  return name ? {title: `${name} · Dev Bowman`, alternates: {canonical: `/${tag}`}} : {}
}

export default async function TagPage({params}) {
  const {tag} = await params
  const [site, feed] = await Promise.all([getSite(), getOHP()])
  if (!site.order.length) throw new Error('No photos came back from Sanity; stopping the build.')
  return <Site site={site} ohp={await buildOHP(feed, site.covers)} initial={routeFor(site, tag)} />
}
