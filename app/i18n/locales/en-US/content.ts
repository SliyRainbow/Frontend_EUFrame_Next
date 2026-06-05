/**
 * Content page messages: home hero, channel pages, video detail.
 * Mirror of [zh-CN/content](../zh-CN/content.ts).
 */
export default {
  home: {
    heroTitle: 'EUFRAME NEXT',
    heroSubtitle: 'CONNECT TO THE WORLD OF LOVE',
    hot: 'Trending',
    latest: 'Latest',
    refresh: 'Shuffle',
    following: 'Following',
    filters: {
      video: 'Video',
      music: 'Music',
      games: 'Games',
      gallery: 'Gallery'
    },
    types: {
      video: 'Video',
      music: 'Music',
      gallery: 'Gallery',
      game: 'Game resource',
      literature: 'Literature'
    },
    inserts: {
      todayMusic: 'Today in Music',
      musicTrackOne: 'Summer Breeze',
      musicTrackTwo: 'Starry Roaming',
      trending: 'Trending Now',
      trendingOne: 'Top video today',
      trendingTwo: 'Rising songs'
    },
    cardTitle: 'Content card',
    cardMeta: 'User_1 · 3 days ago'
  },
  pages: {
    common: {
      tabs: { hot: 'Trending', latest: 'Latest', recommend: 'For you' },
      refresh: 'Shuffle',
      empty: 'This channel is under construction'
    },
    video:      { title: 'Video',       description: 'A world of moving images, waiting to be discovered', sections: { featured: 'Featured', subtext: 'Editor\'s Pick · Updated Daily' } },
    gallery:    { title: 'Gallery',     description: 'A picture says more than words, share what you see', sections: { allGenres: 'All' } },
    music:      { title: 'Music',       description: 'Sounds across genres, every note resonates',  sections: { playlists: 'Featured Playlists', tracks: 'Trending Tracks', charts: 'Charts' } },
    games:      { title: 'Games',       description: 'Discover great games and share your highlights', sections: { recommend: 'Hand-picked', recommendSubtext: 'Editor\'s Pick · Indie favorites', latest: 'Recently added' } },
    literature: { title: 'Literature',  description: 'From short stories to long sagas, dive into reading', sections: { editor: 'Editor\'s Pick', editorSubtext: 'Worth reading this week', alsoRead: 'Also reading', latest: 'Latest works' } },
    community:  { title: 'Discussions', description: 'Speak your mind here',                          tabs: { follow: 'Following' } },
    market:     { title: 'Market',      description: 'Curated goods, take what you love home',        tabs: { new: 'New', sale: 'Sale' }, soldCount: 'Sold {count}' }
  },
  user: {
    fallbackName: 'User {id}',
    emptyBio: 'This user has not filled in a bio yet'
  },
  video: {
    detail: {
      loadFailed: 'Failed to load. Please try again later.',
      retry: 'Reload',
      emptyDescription: 'No description yet',
      resourceInfo: 'Resource info',
      resourceBanner: 'Public resource · Secure delivery',
      promotionTag: 'Promotion',
      promotionTitle: 'Join the EUFrame Pro creator program',
      promotionSubtitle: 'Unlock 4K downloads, unlimited cloud storage, and exclusive featured slots.',
      watchingSuffix: 'watching',
      danmakuCountPrefix: 'Danmaku',
      danmakuPlaceholder: 'Send a friendly danmaku',
      danmakuPlaceholderOff: 'Danmaku is off',
      danmakuPlaceholderGuestPrefix: 'Please',
      danmakuPlaceholderGuestSuffix: 'or',
      loginLink: 'sign in',
      registerLink: 'register',
      send: 'Send',
      sendGuest: 'Send',
      sendGuestNotice: 'Please sign in or register first',
      styleModeLabel: 'Mode',
      styleColorLabel: 'Color',
      styleToggleTitle: 'Danmaku style ({mode})',
      styleToggleTitleOff: 'Danmaku is off',
      modes: {
        scroll: 'Scroll',
        top: 'Top',
        bottom: 'Bottom'
      },
      menu: {
        videoStats: 'Video stats',
        copyUrl: 'Copy video URL'
      },
      episodes: {
        title: 'Episodes',
        seeAll: 'All',
        toGrid: 'Switch to grid view',
        toList: 'Switch to list view'
      },
      author: {
        followed: 'Following',
        follow: 'Follow',
        directMessage: 'Message',
        userCenter: 'User center',
        composeArticle: 'New post',
        stats: {
          videos: 'Videos',
          following: 'Following',
          followers: 'Followers'
        }
      },
      comments: {
        title: 'Comments',
        sortHot: 'Hot',
        sortLatest: 'Latest',
        placeholder: 'Share your thoughts...',
        placeholderGuest: 'Sign in to leave a comment',
        submit: 'Post',
        submitting: 'Posting...',
        empty: 'No comments yet. Be the first!',
        like: 'Like',
        reply: 'Reply',
        cancelReply: 'Cancel',
        replyingTo: 'replying to',
        replyPlaceholder: 'Reply to {user}:',
        loadMore: 'Load more comments'
      },
      recommendations: {
        title: 'You might like'
      },
      actions: {
        like: 'Like',
        favorite: 'Favorite',
        comment: 'Comment',
        download: 'Download',
        share: 'Share'
      },
      commentItem: {
        levelBadge: 'LV1'
      }
    }
  }
}
