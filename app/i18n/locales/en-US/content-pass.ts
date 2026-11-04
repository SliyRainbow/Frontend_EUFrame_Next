/**
 * Copy for the content pass in the user center: your current pass, plans on sale and buying. Admin plan management
 * lives in admin.contentPassPlans; prices, durations and payment methods shared with the platform shop live in systemShop.
 */
export default {
  contentPass: {
    title: 'Content pass',
    description: 'A pass opens works with higher content ratings, paid with points or balance. When it expires you are back to the site default.',
    loadFailed: 'The content pass failed to load',
    plansTitle: 'Plans on sale',
    noPlans: 'No content pass plans are on sale right now',
    ratings: {
      TEEN: { label: 'Teen', hint: 'Opens works rated Teen and below' },
      MATURE: { label: 'Mature', hint: 'Opens works rated Mature and below' },
      ADULT: { label: 'Adults only', hint: 'Opens works of every rating' }
    },
    methods: {
      LEGACY_VIP: 'Migrated from the old site',
      ADMIN_GRANT: 'Granted by an admin',
      PURCHASE: 'Purchased'
    },
    status: {
      title: '{rating} pass',
      active: 'Active',
      expired: 'Expired',
      none: 'No pass yet',
      noneHint: 'You can see works within the site default ratings; a pass opens more.'
    },
    plan: {
      result: 'After buying: {expiry}'
    },
    actions: {
      buy: 'Get it',
      renew: 'Renew',
      upgrade: 'Upgrade',
      unavailable: 'Not available'
    },
    unavailable: {
      ALREADY_PERMANENT: 'You already hold this rating for good',
      HIGHER_RATING_HELD: 'You hold a pass with a higher rating',
      PERMANENT_LOWER_HELD: 'You hold a permanent pass; upgrade with a permanent plan',
      RENEWAL_LIMIT: 'A pass can be saved up for ten years at most; renew after using some',
      UNDER_AGE: 'According to the birthday in your profile you are under 18'
    },
    purchase: {
      title: 'Get a content pass',
      renewTitle: 'Renew your pass',
      upgradeTitle: 'Upgrade your pass',
      successTitle: 'Done',
      result: 'After buying: {rating} pass, {expiry}',
      shorter: 'Your current {current} pass: {currentExpiry}. After upgrading, the {rating} pass: {newExpiry}. It ends sooner, and the {current} pass is not kept afterwards.',
      acceptShorter: 'I understand the upgrade ends sooner and still want it',
      ageHint: 'This plan includes adult-rated works and is only open to users aged 18 or over.',
      ageAttestation: 'I confirm I am 18 or older',
      done: 'You bought “{name}”',
      stale: 'The price or your pass just changed, so nothing was charged. The page has been refreshed; check again before buying.',
      close: 'Done'
    }
  }
}
