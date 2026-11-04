/**
 * Copy for the platform shop (decorations): the shop, buying, the wardrobe and how decorations show up.
 * The admin catalog copy lives in admin.decorations; the user's own theme lives in theme.
 */
export default {
  decoration: {
    kinds: {
      AVATAR_FRAME: 'Avatar frame',
      USER_TITLE: 'Title'
    },
    preview: {
      nickname: 'Your name'
    },
    shop: {
      title: 'Decoration shop',
      description: 'Avatar frames and titles, paid with points or balance. Once worn, others see them on your profile and comments.',
      buy: 'Buy',
      renew: 'Renew',
      owned: 'Owned',
      ownedTimed: 'Owned · renewable',
      empty: 'Nothing on sale in this category yet',
      loadFailed: 'Decorations failed to load',
      more: 'Load more'
    },
    purchase: {
      title: 'Buy decoration',
      renewTitle: 'Renew decoration',
      successTitle: 'Purchased',
      renewHint: 'A renewal extends from the current expiry; an expired one starts from now.',
      done: 'You bought “{name}”',
      priceChanged: 'The price just changed, so nothing was charged. The shop has been refreshed; check the new price before buying.',
      wearNow: 'Wear it now',
      later: 'Later'
    },
    wardrobe: {
      title: 'My decorations',
      description: 'Frames and titles show on your profile and comments once worn.',
      empty: 'No decorations yet. Have a look at the decoration shop.',
      loadFailed: 'Decorations failed to load',
      wearing: 'Wearing',
      expired: 'Expired',
      equip: 'Wear',
      unequip: 'Take off',
      renew: 'Renew',
      equipped: 'Now wearing “{name}”'
    }
  }
}
