/**
 * SEO copy: title and description i18n namespace.
 *
 * Mirrors zh-CN/seo.ts. Adding a key here without zh-CN equivalent (or vice-versa) breaks i18n
 * type checking — keep both in sync. Length guidelines: titles unsuffixed (titleTemplate adds
 * "- EUFrame NEXT"), descriptions 150-160 chars with a self-contained first sentence.
 */
export default {
  seo: {
    home: {
      title: 'Home',
      description: 'EUFrame NEXT is a next-generation archive and curation platform for My Little Pony fan creations — videos, art, music, fiction, games and merch from the global Brony community.'
    },
    forum: {
      index: {
        title: 'Forum',
        description: 'The community forum of EUFrame NEXT: introductions, casual chat, canon discussion and site feedback. Start a topic and talk with bronies around the world.'
      },
      topic: {
        descriptionFallback: 'Join this discussion on the EUFrame NEXT forum and share your thoughts with fellow fans.'
      }
    },
    video: {
      index: {
        title: 'Videos',
        description: 'A festival of light and rhythm — fan animations, PMVs, lore breakdowns and beat-synced edits. From technically dazzling shorts to "20% cooler" moments, every frame reflects Brony creators’ love.'
      },
      detail: {
        descriptionFallback: 'Watch this MLP fan video on EUFrame NEXT and join the global Brony community to share what you discover.'
      }
    },
    gallery: {
      title: 'Gallery',
      description: 'A kaleidoscope of Equestria built by artists worldwide — from the Mane 6’s warmest moments, to epic battles, to the boundless possibilities of OC characters. Every piece is a window into a parallel pony universe.'
    },
    music: {
      title: 'Music',
      description: 'Friendship is the universe’s most harmonious song. Original MLP fan music — electronic remixes of the show, symphonic epics for beloved characters, soul-touching originals. Put on your headphones and feel the harmony.'
    },
    musicPopular: {
      title: 'Popular Music',
      description: 'Browse the MLP fan music and popular releases getting the most community attention.'
    },
    musicLatest: {
      title: 'Latest Music',
      description: 'Discover newly published MLP fan music, fresh tracks, and recent releases.'
    },
    games: {
      title: 'Games',
      description: 'Step hoof-first into Equestria. Fan-made MLP games from Brony developers worldwide give imagination a new interactive form, letting you live the adventures you’ve always dreamed of.'
    },
    literature: {
      title: 'Literature',
      description: 'When the animation curtain falls, the story continues. Original MLP fan fiction — Canterlot court intrigue, Everfree Forest expeditions, intimate slice-of-life moments and world-shaking epics. Ready for a text adventure?'
    },
    community: {
      title: 'Discussions',
      description: 'Where minds and hearts collide — show lore, fan creation showcases, the latest movie and season discussions. Join the global Brony community to talk about Equestria’s past, present and future.'
    },
    market: {
      title: 'Market',
      searchTitle: 'Products matching “{keyword}”',
      description: 'Bring a piece of Equestria home. Curated merch from official and fan creators — pins, figures, art books, apparel, and limited collabs. Carry your love for the show from screen to everyday life.'
    },
    user: {
      descriptionWithBio: '{nickname}: {bio}',
      descriptionFallback: '{nickname}’s profile on EUFrame NEXT — see their submitted creations, activity and favorites.'
    },
    account: {
      hubTitle: '{nickname}’s account center',
      profile: 'Profile - Account center',
      security: 'Security - Account center',
      growth: 'Level - Account center',
      wallet: 'Wallet - Account center'
    },
    messages: {
      title: 'Messages'
    },
    search: {
      title: 'Search',
      titleWithQuery: 'Search results for "{q}"'
    }
  }
}
