import {createElement} from 'react'
import {defineArrayMember, defineField, defineType} from 'sanity'
import {orderRankField, orderRankOrdering} from '@sanity/orderable-document-list'
import {FeatureInput} from '../components/FeatureInput'
import {PhotoInput} from '../components/PhotoInput'
import {ImagesWithBulkTags} from '../components/ImagesWithBulkTags'
import {TaggedPhotos} from '../components/TaggedPhotos'
import {LibraryImageInput} from '../components/LibraryImageInput'
import {PaletteColorInput} from '../components/PaletteColorInput'
import {PersonPhotosInput} from '../components/PersonPhotosInput'

export const project = defineType({
  name: 'project',
  title: 'Shoot',
  type: 'document',
  orderings: [{title: 'A to Z', name: 'titleAsc', by: [{field: 'title', direction: 'asc'}]}],
  fields: [
    orderRankField({type: 'project', newItemPosition: 'before'}),
    defineField({
      name: 'title',
      title: 'Title',
      type: 'string',
      description: 'A project, e.g. "Kara Young for Interview Magazine". Only you see this name. Photos of just one person that aren’t a project go in the People index instead (they can still be tagged with Selects there).',
      validation: (r) => r.required(),
    }),
    defineField({
      name: 'images',
      title: 'Images',
      type: 'array',
      description:
        'Drag several files in at once. Drag to reorder. Click an image to tag it on its own or set the hotspot (what stays in frame when cropped to 4:5).',
      components: {input: ImagesWithBulkTags},
      options: {layout: 'grid'},
      of: [
        defineArrayMember({
          type: 'image',
          options: {hotspot: true},
          fields: [
            defineField({
              name: 'tags',
              type: 'array',
              title: 'Selects',
              description: 'Which Selects this photo shows up in.',
              of: [defineArrayMember({type: 'reference', to: [{type: 'category'}]})],
            }),
            defineField({
              name: 'people',
              title: 'People',
              type: 'array',
              description: 'Who is in the photo. The photo also shows on their page in the People index.',
              of: [defineArrayMember({type: 'reference', to: [{type: 'person'}]})],
            }),
            defineField({
              name: 'caption',
              title: 'Caption',
              type: 'string',
              hidden: true, // no longer shown on the site; kept so old notes aren't lost
            }),
            defineField({
              name: 'link',
              title: 'Link',
              type: 'url',
              description: 'Optional. Clicking the middle of this photo opens it (e.g. the article). Leave empty to use the shoot’s Link.',
            }),
            defineField({name: 'alt', title: 'Description (for screen readers)', type: 'string'}),
          ],
        }),
      ],
      validation: (r) => r.required().min(1),
    }),
    defineField({
      name: 'info',
      title: 'Information',
      type: 'text',
      rows: 3,
      description: 'Optional credits or a line of context, shown under the images.',
    }),
    defineField({name: 'year', title: 'Year', type: 'number'}),
    defineField({
      name: 'link',
      title: 'Link',
      type: 'url',
      description: 'Optional: the published story or campaign. Clicking the middle of any photo in this shoot opens it.',
    }),
  ],
  preview: {
    select: {title: 'title', year: 'year', media: 'images.0'},
    prepare: ({title, year, media}) => ({title, subtitle: year ? String(year) : undefined, media}),
  },
})

export const siteSettings = defineType({
  name: 'siteSettings',
  title: 'Site settings',
  type: 'document',
  fields: [
    defineField({
      name: 'portrait',
      title: 'Portrait',
      type: 'image',
      description: 'Used on About when there are no About photos.',
      options: {hotspot: true},
      components: {input: LibraryImageInput},
      fields: [defineField({name: 'alt', title: 'Description (for screen readers)', type: 'string'})],
    }),
    defineField({
      name: 'bio',
      title: 'Bio',
      type: 'array',
      description: 'The text on About. Each paragraph is its own block.',
      of: [defineArrayMember({type: 'block', styles: [{title: 'Normal', value: 'normal'}], lists: []})],
    }),
    defineField({
      name: 'aboutPhotos',
      title: 'About photos',
      type: 'array',
      description: 'Shown on About, fading from one to the next. Leave empty to use the Portrait.',
      options: {layout: 'grid'},
      of: [defineArrayMember({type: 'image', options: {hotspot: true}, components: {input: LibraryImageInput}})],
    }),
    defineField({
      name: 'home',
      title: 'Home page',
      type: 'array',
      description:
        'The collage on the home page, top to bottom. Each row holds one or two photos. Leave empty and the site lays out the newest photos for you.',
      of: [defineArrayMember({type: 'homeRow'})],
    }),
    defineField({name: 'email', title: 'Contact email', type: 'string'}),
    defineField({
      name: 'favicon',
      title: 'Favicon',
      type: 'image',
      description: 'The little icon in the browser tab. Use a square image, at least 512 × 512. Leave empty for the pink dot.',
      options: {hotspot: true},
    }),
    defineField({
      name: 'shareImage',
      title: 'Sharing image',
      type: 'image',
      options: {hotspot: true},
      components: {input: LibraryImageInput},
      description:
        'The picture shown when someone sends a link to dev.pictures (texts, Instagram DMs, Slack…). It’s cropped wide (1200 × 630); set the hotspot to keep the right part in frame. Apps cache previews, so changes can take a while to show up.',
    }),
    defineField({
      name: 'shareTitle',
      title: 'Sharing title',
      type: 'string',
      description: 'Optional. The bold title in link previews, e.g. "Dev Bowman Photography ✿". It’s the only text iMessage shows besides the picture. Leave empty for: "Dev Bowman".',
    }),
    defineField({
      name: 'shareText',
      title: 'Sharing line',
      type: 'string',
      description: 'Optional. The smaller line under the title in Slack, X and other apps (iMessage doesn’t show it). Leave empty for: "Dev Bowman, film photographer based in Brooklyn, and the creator of ONE HOUR PHOTO."',
    }),
    defineField({
      name: 'showOhpSwitch',
      title: 'Show the Dev Bowman / ONE HOUR PHOTO switch',
      type: 'boolean',
      initialValue: false,
      description: 'The slider at the top of the site that flips over to ONE HOUR PHOTO. Off: it’s hidden and the site is just your work.',
    }),
    defineField({
      name: 'ohpIntro',
      title: 'ONE HOUR PHOTO intro',
      type: 'text',
      rows: 2,
      description: 'The line at the top of the ONE HOUR PHOTO side. It links to your Substack.',
    }),
    defineField({
      name: 'links',
      title: 'Links',
      type: 'array',
      of: [
        defineArrayMember({
          type: 'object',
          name: 'link',
          fields: [
            defineField({name: 'label', type: 'string', validation: (r) => r.required()}),
            defineField({name: 'url', type: 'url', validation: (r) => r.required()}),
          ],
        }),
      ],
    }),
  ],
  preview: {prepare: () => ({title: 'Site settings'})},
})

export const ohpCover = defineType({
  name: 'ohpCover',
  title: 'ONE HOUR PHOTO feature',
  type: 'document',
  orderings: [orderRankOrdering],
  fields: [
    orderRankField({type: 'ohpCover', newItemPosition: 'before'}),
    defineField({name: 'postTitle', title: 'Post', type: 'string', readOnly: true, hidden: ({value}) => !value}),
    defineField({
      name: 'feature',
      title: 'Feature',
      type: 'string',
      description: 'Filled in automatically for your latest 20 posts. Paste a link to pin an older one.',
      components: {input: FeatureInput},
      hidden: ({document}) => !!document?.postTitle,
      validation: (r) => r.required(),
    }),
    defineField({
      name: 'name',
      title: 'Name on the site',
      type: 'string',
      description: 'Optional. Replaces the name shown under the cover, e.g. "Sarah Squirm".',
    }),
    defineField({
      name: 'pinned',
      title: 'Pin to the front',
      type: 'boolean',
      description:
        'Pinned features always show first with a pin icon and stay even after they leave your latest 20 posts. Up to 5. Drag in the list to order them.',
      initialValue: false,
      validation: (r) =>
        r.custom(async (value, ctx) => {
          if (!value) return true
          const id = String(ctx.document?._id || '').replace(/^drafts\./, '')
          const others = await ctx
            .getClient({apiVersion: '2025-10-01'})
            .fetch('count(*[_type == "ohpCover" && pinned == true && !(_id in path("drafts.**")) && _id != $id])', {id})
          return others >= 5 ? 'You can pin up to 5 features. Unpin one first.' : true
        }),
    }),
    defineField({
      name: 'photo',
      title: 'Cover photo',
      type: 'number',
      description: 'Click any photo from the post to make it the cover.',
      components: {input: PhotoInput},
      initialValue: 1,
    }),
    defineField({
      name: 'coverUrl',
      title: 'Cover image link',
      type: 'url',
      description:
        'Optional. Paste an image address (for example, right-click a photo on Substack → Copy Image Address). This wins over the photo picked above.',
    }),
    defineField({
      name: 'image',
      title: 'Upload a different cover',
      type: 'image',
      options: {hotspot: true},
      description: 'Optional. Upload an image that isn’t in the post. This wins over everything above.',
    }),
    defineField({
      name: 'hidden',
      title: 'Hide this feature on the site',
      type: 'boolean',
      initialValue: false,
    }),
    defineField({name: 'postDate', type: 'datetime', hidden: true, readOnly: true}),
    defineField({name: 'thumb', type: 'url', hidden: true, readOnly: true}),
    defineField({name: 'postInfo', type: 'string', hidden: true, readOnly: true}),
    defineField({name: 'frames', type: 'array', of: [{type: 'string'}], hidden: true, readOnly: true}),
  ],
  preview: {
    select: {
      feature: 'feature',
      postTitle: 'postTitle',
      name: 'name',
      hidden: 'hidden',
      pinned: 'pinned',
      thumb: 'thumb',
      frames: 'frames',
      photo: 'photo',
      coverUrl: 'coverUrl',
      image: 'image',
    },
    prepare: ({feature, postTitle, name, hidden, pinned, thumb, frames, photo, coverUrl, image}) => {
      const src = coverUrl || (frames && frames[(photo || 1) - 1]) || thumb
      return {
        title: (pinned ? '📌 ' : '') + (name || postTitle || (feature || '').replace(/^.*\/p\//, '').replace(/-/g, ' ') || 'New feature'),
        subtitle: [hidden ? 'Hidden' : null, name && postTitle ? postTitle : null].filter(Boolean).join(' · ') || undefined,
        media:
          image ||
          (src
            ? createElement('img', {src, alt: '', style: {width: '100%', height: '100%', objectFit: 'cover'}})
            : undefined),
      }
    },
  },
})

export const category = defineType({
  name: 'category',
  title: 'Select',
  type: 'document',
  orderings: [orderRankOrdering],
  fields: [
    // The photo order on the site, set by dragging photos on this page (see TaggedPhotos).
    defineField({name: 'photoOrder', type: 'array', of: [{type: 'string'}], hidden: true}),
    orderRankField({type: 'category', newItemPosition: 'after'}),
    defineField({name: 'title', title: 'Name', type: 'string', validation: (r) => r.required()}),
    defineField({
      name: 'intro',
      title: 'Intro',
      type: 'text',
      rows: 3,
      description: 'Two or three sentences shown above the photos.',
    }),
    defineField({
      name: 'cover',
      title: 'Cover',
      type: 'image',
      options: {hotspot: true},
      components: {input: LibraryImageInput},
      description: 'Optional. The photo on the Selects page. Leave empty to use the first photo.',
    }),
    defineField({
      name: 'color',
      title: 'Color',
      type: 'string',
      description: 'The name turns this color on hover. Leave empty and the site picks one from the palette.',
      components: {input: PaletteColorInput},
      validation: (r) => r.regex(/^#[0-9a-fA-F]{6}$/, {name: 'hex color'}),
    }),
    defineField({
      name: 'photos',
      title: 'Photos with this tag',
      type: 'string',
      description: 'Drag to set the order on the site; tick photos to take them out of this Select. Changes go live right away.',
      readOnly: true,
      components: {input: TaggedPhotos},
    }),
  ],
  preview: {select: {title: 'title', media: 'cover'}},
})

export const person = defineType({
  name: 'person',
  title: 'Person',
  type: 'document',
  fields: [
    defineField({name: 'name', title: 'Name', type: 'string', validation: (r) => r.required()}),
    defineField({
      name: 'color',
      title: 'Color',
      type: 'string',
      description: 'The name turns this color on hover. Leave empty and the site picks one from the palette.',
      components: {input: PaletteColorInput},
      validation: (r) => r.regex(/^#[0-9a-fA-F]{6}$/, {name: 'hex color'}),
    }),
    defineField({
      name: 'credit',
      title: 'For',
      type: 'string',
      description:
        'Optional. Who their photos here were for, e.g. "ONE HOUR PHOTO". Shows as "Tefi Pessoa for ONE HOUR PHOTO" when a photo is opened. A photo can say otherwise in its own For box.',
    }),
    defineField({
      name: 'link',
      title: 'Link',
      type: 'url',
      description:
        'Optional. Their feature, e.g. the ONE HOUR PHOTO post. Clicking the middle of any of their photos (or the name under it) opens it. A photo can have its own Link instead.',
    }),
    defineField({
      name: 'images',
      title: 'Photos',
      type: 'array',
      description:
        'Photos of this person. Drag several in at once; drag to reorder. Tag any with Selects (e.g. Portraits) to show them there too. Photos from Shoots where they’re tagged show on their page as well, after these.',
      components: {input: PersonPhotosInput},
      options: {layout: 'grid'},
      of: [
        defineArrayMember({
          type: 'image',
          options: {hotspot: true},
          fields: [
            defineField({
              name: 'tags',
              type: 'array',
              title: 'Selects',
              description: 'Optional. Which Selects this photo also shows up in, e.g. Portraits.',
              of: [defineArrayMember({type: 'reference', to: [{type: 'category'}]})],
            }),
            defineField({
              name: 'credit',
              title: 'For',
              type: 'string',
              description: 'Optional. Who this photo was for, if different from the person’s For above, e.g. "Interview Magazine".',
            }),
            defineField({
              name: 'people',
              title: 'Also in this photo',
              type: 'array',
              description: 'Optional. Anyone else in it; the photo shows on their page too.',
              of: [defineArrayMember({type: 'reference', to: [{type: 'person'}]})],
            }),
            defineField({
              name: 'link',
              title: 'Link',
              type: 'url',
              description: 'Optional. Only if this photo should open something other than the person’s Link above.',
            }),
            defineField({name: 'caption', type: 'string', hidden: true}),
            defineField({name: 'alt', title: 'Description (for screen readers)', type: 'string'}),
          ],
        }),
      ],
    }),
    defineField({
      name: 'ohpPost',
      title: 'ONE HOUR PHOTO post',
      type: 'string',
      readOnly: true,
      hidden: ({value}) => !value,
      description: 'Added automatically from this ONE HOUR PHOTO post.',
    }),
    defineField({
      name: 'hidden',
      title: 'Leave out of the People index',
      type: 'boolean',
      initialValue: false,
    }),
  ],
  orderings: [{title: 'Name', name: 'name', by: [{field: 'name', direction: 'asc'}]}],
  preview: {
    select: {title: 'name', hidden: 'hidden', media: 'images.0', n: 'images'},
    prepare: ({title, hidden, media, n}) => {
      const count = n ? Object.keys(n).length : 0
      return {title, media, subtitle: [hidden ? 'Hidden' : null, count ? `${count} photo${count === 1 ? '' : 's'}` : null].filter(Boolean).join(' · ') || undefined}
    },
  },
})

const SIZES = [
  {title: 'Extra small', value: 'XS'},
  {title: 'Small', value: 'S'},
  {title: 'Medium', value: 'M'},
  {title: 'Large', value: 'L'},
  {title: 'Extra large', value: 'XL'},
  {title: 'Huge', value: 'XXL'},
  {title: 'Full width', value: 'FULL'},
]

export const homeItem = defineType({
  name: 'homeItem',
  title: 'Photo',
  type: 'object',
  fields: [
    defineField({
      name: 'image',
      title: 'Photo',
      type: 'image',
      options: {hotspot: true},
      components: {input: LibraryImageInput},
      description: 'Choose from your shoots (search by name), or drop in a new photo.',
      validation: (r) => r.required(),
    }),
    defineField({name: 'size', title: 'Size', type: 'string', options: {list: SIZES}, initialValue: 'M'}),
    defineField({
      name: 'x',
      title: 'Position',
      type: 'string',
      description: 'left, center, right, or a column from 1 to 24.',
      initialValue: 'center',
      validation: (r) => r.regex(/^(left|center|right|[1-9]|1[0-9]|2[0-4])$/, {name: 'position'}),
    }),
    defineField({
      name: 'y',
      title: 'Line up',
      type: 'string',
      options: {list: ['top', 'center', 'bottom'], layout: 'radio', direction: 'horizontal'},
      initialValue: 'top',
    }),
  ],
  preview: {
    select: {media: 'image', size: 'size', x: 'x'},
    prepare: ({media, size, x}) => ({title: [size, x].filter(Boolean).join(' · '), media}),
  },
})

export const homeRow = defineType({
  name: 'homeRow',
  title: 'Row',
  type: 'object',
  fields: [
    defineField({
      name: 'items',
      title: 'Photos',
      type: 'array',
      of: [defineArrayMember({type: 'homeItem'})],
      validation: (r) => r.min(1).max(2),
    }),
  ],
  preview: {
    select: {a: 'items.0.image', b: 'items.1.image', n: 'items'},
    prepare: ({a, n}) => ({title: `${(n && Object.keys(n).length) || 0} photo row`, media: a}),
  },
})

export const schemaTypes = [project, siteSettings, ohpCover, category, person, homeItem, homeRow]
