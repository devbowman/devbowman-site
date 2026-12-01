'use client'

import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'
import {visionTool} from '@sanity/vision'
import {projectId, dataset, apiVersion} from './sanity/env'
import {schemaTypes} from './sanity/schemas'
import {structure} from './sanity/structure'
import {OhpSyncLayout} from './sanity/components/OhpSyncLayout'
import {BulkPublish} from './sanity/components/BulkPublish'
import {PublishIcon} from '@sanity/icons/Publish'
import {ImageIcon} from '@sanity/icons/Image'
import {HiRes} from './sanity/components/HiRes'

export default defineConfig({
  name: 'default',
  title: 'dev.pictures',
  basePath: '/studio',
  projectId,
  dataset,
  schema: {
    types: schemaTypes,
    // Site settings is a single document: hide it from "create new"
    templates: (templates) => templates.filter((t) => t.schemaType !== 'siteSettings'),
  },
  document: {
    actions: (actions, {schemaType}) =>
      schemaType === 'siteSettings'
        ? actions.filter(({action}) => !['unpublish', 'delete', 'duplicate'].includes(action))
        : actions,
  },
  plugins: [structureTool({structure}), visionTool({defaultApiVersion: apiVersion})],
  // Top bar: "Publish" puts many changes live at once; "Hi-res" swaps low-res photos for the originals.
  tools: (prev) => [
    ...prev,
    {name: 'publish', title: 'Publish', icon: PublishIcon, component: BulkPublish},
    {name: 'hi-res', title: 'Hi-res', icon: ImageIcon, component: HiRes},
  ],
  studio: {components: {layout: OhpSyncLayout}},
})
