import {orderableDocumentListDeskItem} from '@sanity/orderable-document-list'

export const structure = (S, context) =>
  S.list()
    .title('dev.pictures')
    .items([
      S.listItem()
        .title('Site settings')
        .id('siteSettings')
        .child(S.document().schemaType('siteSettings').documentId('siteSettings').title('Site settings')),
      S.divider(),
      // Shoots A to Z (their order doesn't show anywhere on the site).
      S.listItem()
        .title('Shoots')
        .schemaType('project')
        .child(S.documentTypeList('project').title('Shoots').defaultOrdering([{field: 'title', direction: 'asc'}])),
      orderableDocumentListDeskItem({type: 'category', title: 'Selects', S, context}),
      S.documentTypeListItem('person').title('People index'),
      orderableDocumentListDeskItem({type: 'ohpCover', title: 'ONE HOUR PHOTO features', S, context}),
    ])
