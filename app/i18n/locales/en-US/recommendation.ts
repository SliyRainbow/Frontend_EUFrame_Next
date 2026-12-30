/**
 * User-facing recommendation copy: the interest onboarding and "Not interested" on the home page,
 * the Recommendation settings page with its two inner pages (interest tags, hidden content),
 * and the one privacy switch each on the history and settings pages. History itself lives under account.history.
 */
export default {
  recommendation: {
    settings: {
      title: 'Recommendation settings',
      description: 'Recommendations draw on what you view, like, comment on, favorite and follow, plus the interests you pick.',
      back: 'Back to recommendation settings',
      howItWorks: 'How recommendations work',
      basis: 'Based on: works you recently viewed for more than 5 seconds, your likes, comments and favorites, the creators you follow, and the interests you picked. Recent activity counts for more.',
      method: 'Method: we find the tags and creators you prefer, look for works similar to the ones you like and for other parts of the same series, and rank them together with trending and newly published works. One creator or type will not crowd the list, and some slots are kept for things you have not tried yet. Each recommended card says above it why it was picked.',
      boundary: 'Limits: only works allowed by your current content rating are recommended. Only you can see your viewing history, and it is deleted automatically after 180 days.',
      interestsHint: 'The interests recommendations draw on: pick a few yourself or remove the ones you do not want',
      notInterestedHint: 'Works, creators and tags you marked as not interested; bring them back any time'
    },
    privacy: {
      personalized: 'Personalized recommendations',
      personalizedHint: 'Recommends works based on what you view, like, comment on, favorite and follow. When off, home and section feeds rotate public works without using your personal data.',
      history: 'Record viewing history',
      historyHint: 'When off, new views are not recorded. Existing records are kept; you can remove them one by one or clear them all.',
      loadFailed: 'Could not load this setting. Please try again.'
    },
    onboarding: {
      title: 'Pick a few things you like',
      hint: 'Your recommendations will lean towards these. You can change them any time in recommendation settings.',
      skip: 'Skip',
      done: 'Done'
    },
    interests: {
      title: 'Interest tags',
      description: 'Recommendations draw on these interests. Remove one and it no longer drives what you are shown.',
      declared: 'Picked by you',
      declaredEmpty: 'Nothing picked yet. Choose a few you like.',
      noOptions: 'There are no interests to choose from yet.',
      removeDeclared: 'Remove "{name}" from your picks',
      choose: 'Choose interests',
      chooseHint: 'Up to {max}. Picked interests feed straight into your recommendations.',
      pickerLabel: 'Interests to choose from',
      selected: '{count} selected',
      full: 'Up to {max}',
      inferred: 'Inferred from your activity',
      inferredHint: 'Inferred from what you view, like and favorite, strongest first. Removed ones go to Hidden content, where you can restore them.',
      inferredOff: 'Personalized recommendations are off, so no interests are inferred.',
      inferredEmpty: 'There is not enough activity to infer your interests yet. View, like or favorite works you enjoy.',
      removeInferred: 'Stop recommending by "{name}"',
      muted: '"{name}" removed. You can restore it under Hidden content.',
      loadFailed: 'Could not load your selected interests. Please try again.',
      profileLoadFailed: 'Could not load inferred interests. Please try again.'
    },
    muted: {
      title: 'Hidden content',
      hint: 'Dismissed works and authors are excluded from home, section and related recommendations. Tag feedback lowers the ranking of related content. Latest, popular, search and following feeds keep their usual ordering.',
      tags: 'Tags ({count})',
      tagsHint: 'Tap × on a tag to restore it.',
      authors: 'Creators ({count})',
      articles: 'Works ({count})',
      articlesHint: 'Only the latest 2000 are kept; older ones come back on their own.',
      none: 'None',
      restore: 'Restore',
      restoreNamed: 'Restore "{name}"',
      restoreAll: 'Restore all',
      restoredAll: 'Restored {count} works',
      pagination: 'Works pages',
      previous: 'Previous',
      next: 'Next',
      pageOf: 'Page {page} of {total}',
      loadFailed: 'Could not load hidden content. Please try again.'
    },
    reason: {
      following: 'From a creator you follow',
      interest: 'Because you like "{subject}"',
      interestGeneric: 'Matches your interests',
      similar: 'People who viewed “{subject}” also view this',
      similarGeneric: 'Popular with people who like similar works',
      title: 'Because you viewed “{subject}”',
      titleGeneric: 'Related to something you viewed',
      trending: 'Trending now',
      fresh: 'Newly published',
      discovery: 'Discover more works'
    },
    notInterested: {
      menu: 'Not interested',
      article: 'Not interested',
      author: 'Hide {name}',
      tag: 'Hide "{name}"',
      loading: 'Loading more options…',
      undo: 'Undo',
      manage: 'Manage',
      dismissed: {
        article: 'This work will not be recommended to you again',
        author: 'Works by {name} will no longer be recommended',
        tag: 'You will see less about "{name}"'
      }
    }
  }
}
