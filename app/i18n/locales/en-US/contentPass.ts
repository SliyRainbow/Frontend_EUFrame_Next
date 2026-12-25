/**
 * Copy for the content pass in the user center: your current pass, plans on sale and buying. Admin plan management
 * lives in admin.contentPassPlans; prices, durations and payment methods shared with the platform shop live in systemShop.
 */
export default {
  contentPass: {
    title: 'Content access',
    premiumName: 'Premium pass',
    temporaryName: 'Temporary premium pass',
    description: 'Only ADULT works require an active premium pass. Both plans provide the same access for different durations. Renewals extend your remaining time.',
    loadFailed: 'The content pass failed to load',
    plansTitle: 'Plans on sale',
    history: { title: 'Purchases', link: 'View purchases in orders and support', empty: 'No purchases yet', failed: 'Could not load purchases', redemption: 'Redeemed with a code' },
    noPlans: 'No content pass plans are on sale right now',
    ratings: {
      TEEN: { label: 'All-Ages Member Pass', hint: 'Unlocks higher download/preview limits and member-only content without adult-rated works' },
      ADULT: { label: 'Premium pass', hint: 'Access ADULT works and full member benefits while the pass is active' }
    },
    methods: {
      LEGACY_VIP: 'Migrated from the old site',
      ADMIN_GRANT: 'Granted by an admin',
      PURCHASE: 'Purchased'
    },
    status: {
      title: 'Premium pass',
      active: 'Active',
      expired: 'Expired',
      none: 'No pass yet',
      noneHint: 'Works below ADULT need no pass. Redeem a premium pass to access ADULT works.'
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
      ALREADY_PERMANENT: 'You already have permanent premium access',
      PLAN_RETIRED: 'This plan is no longer sold. Choose another plan.',
      HIGHER_RATING_HELD: 'You hold a pass with a higher rating',
      PERMANENT_LOWER_HELD: 'You hold a permanent pass; upgrade with a permanent plan',
      RENEWAL_LIMIT: 'A pass can be saved up for ten years at most; renew after using some',
      UNDER_AGE: 'According to the birthday in your profile you are under 18'
    },
    purchase: {
      title: 'Get a content pass',
      renewTitle: 'Renew your pass',
      successTitle: 'Done',
      result: 'After redeeming: {name}, {expiry}',
      ageHint: 'This plan includes adult-rated works and is only open to users aged 18 or over.',
      ageAttestation: 'I confirm I am 18 or older',
      shorterHint: 'Your current pass expires on {current}. After this purchase it will expire on {next}.',
      shorterAttestation: 'I understand and accept the shorter validity period',
      done: 'You bought “{name}”',
      stale: 'The price or your pass just changed, so nothing was charged. The page has been refreshed; check again before buying.',
      close: 'Done'
    }
  }
}
