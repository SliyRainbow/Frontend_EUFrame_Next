/**
 * SEO copy: default page titles and descriptions.
 *
 * Mirrors zh-CN/seo.ts. Home description prefers admin-configured `site_basic.description`
 * when present, falling back to generic creator-community copy here.
 */
export default {
  seo: {
    home: {
      title: 'Home',
      description: 'A multi-media creative archive and community platform bringing together videos, illustrations, music, literature, games, and creator merchandise.'
    },
    forum: {
      index: {
        title: 'Forum',
        description: 'Community discussion boards for introductions, creative exchange, Q&A, and site feedback.'
      },
      topic: {
        descriptionFallback: 'Join this community discussion and share your thoughts with fellow creators and readers.'
      }
    },
    video: {
      index: {
        title: 'Videos',
        description: 'Explore animations, music videos, breakdowns, and creative shorts with adaptive streaming and real-time danmaku.'
      },
      detail: {
        descriptionFallback: 'Watch this video release online and join the community discussion.'
      }
    },
    gallery: {
      title: 'Gallery',
      description: 'Discover illustrations, comics, concept art, and visual collections crafted by community artists.'
    },
    music: {
      title: 'Music',
      description: 'Listen to original tracks, remixes, instrumental albums, and vocal releases with multi-disc playlists and synced lyrics.'
    },
    musicPopular: {
      title: 'Popular Music',
      description: 'Browse the music releases and tracks receiving the most attention across the community.'
    },
    musicLatest: {
      title: 'Latest Music',
      description: 'Discover newly published tracks, albums, and audio works.'
    },
    games: {
      title: 'Games',
      description: 'Explore indie games, interactive fiction, mods, and multi-platform releases from community developers.'
    },
    literature: {
      title: 'Literature',
      description: 'Read serialized novels, short stories, lore essays, and creative writing with chapter navigation and e-book export.'
    },
    community: {
      title: 'Discussions',
      description: 'Connect over creative craft, work reviews, Q&A, and community topics in a welcoming space.'
    },
    market: {
      title: 'Market',
      searchTitle: 'Products matching “{keyword}”',
      description: 'Shop curated creator merchandise, art books, collectibles, and original goods.'
    },
    user: {
      descriptionWithBio: '{nickname}: {bio}',
      descriptionFallback: '{nickname}’s profile — explore their published works, community posts, and public favorites.'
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
