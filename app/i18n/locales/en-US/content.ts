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
    loadFailed: 'Content could not be loaded. Please try again.',
    loadMoreFailed: 'More content could not be loaded',
    retry: 'Try again',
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
    music:      { title: 'Music', description: 'Sounds across genres, every note resonates', emptyAll: 'No music has been published yet', viewAll: 'View all', fallback: { artist: 'Unknown artist', single: 'Single', untitled: 'Untitled track' }, shelves: { popular: { title: 'Popular', subtitle: 'The music getting the most community attention', empty: 'No popular music yet', error: 'Popular music could not be loaded' }, latest: { title: 'Latest', subtitle: 'Freshly published tracks and releases', empty: 'No recent music yet', error: 'Latest music could not be loaded' }, random: { title: 'Random Recommendation', subtitle: 'A fresh set of music for your next listen', shuffle: 'Shuffle', loading: 'Shuffling…', empty: 'No recommendations are available', error: 'Recommendations could not be refreshed. Your previous set is unchanged.', retry: 'Try again' } }, collections: { back: 'Back to Music', navigation: 'Music list categories', loadFailed: 'The music list could not be loaded. Please try again.', loadMoreFailed: 'More music could not be loaded', retry: 'Try again', popular: { tab: 'Popular', title: 'Popular Music', description: 'The music getting the most community attention', empty: 'No popular music yet' }, latest: { tab: 'Latest', title: 'Latest Music', description: 'Freshly published tracks and releases', empty: 'No recent music yet' } } },
    games:      { title: 'Games',       description: 'Discover great games and share your highlights', shelves: { popular: { title: 'Featured Games', subtitle: 'Games drawing the most community attention right now', ranking: 'Popular chart', featuredLabel: 'Featured now', otherSelections: 'More featured games', previous: 'Previous game', next: 'Next game', selectGame: 'Switch to {title}', empty: 'No popular games yet', error: 'Popular games could not be loaded' } }, sections: { latest: 'Recently added', latestSubtext: 'Recently published and collected game resources', loadFailed: 'The game list could not be loaded. Please try again.', retry: 'Try again', empty: 'No games have been published yet' } },
    literature: { title: 'Literature',  description: 'From short stories to long sagas, dive into reading', readingMinutes: '{count} min', metrics: { words: 'Length', readingTime: 'Reading time', views: 'Reads', likes: 'Likes' }, shelves: { popular: { title: 'Popular Reads', subtitle: 'Choose your next read from covers, excerpts, and reader interest', ranking: 'Reader chart', previous: 'Previous work', next: 'Next work', selectBook: 'Switch to {title}', empty: 'No popular literature yet', error: 'Popular literature could not be loaded' } }, sections: { latest: 'Latest works', latestSubtext: 'Freshly published stories, short works, and long reads', loadFailed: 'The literature list could not be loaded. Please try again.', retry: 'Try again', empty: 'No literature has been published yet' } },
    community:  { title: 'Discussions', description: 'Speak your mind here',                          tabs: { follow: 'Following' } },
    market:     { title: 'Market',      description: 'Curated goods, take what you love home',        tabs: { new: 'New', sale: 'Sale' }, soldCount: 'Sold {count}' }
  },
  recommendations: { title: 'More content', subtitle: 'Keep exploring popular videos and music' },
  user: {
    fallbackName: 'User {id}',
    emptyBio: 'This user has not filled in a bio yet'
  },
  music: {
    metadata: { views: 'views', likes: 'likes' },
    player: { previous: 'Previous', next: 'Next', play: 'Play', pause: 'Pause', seek: 'Playback position', volume: 'Volume', repeat: 'Repeat mode', mute: 'Mute', unmute: 'Unmute', switchToLyrics: 'Show scrolling lyrics', switchToRecord: 'Show record and track information', queue: 'Play queue', expandQueue: 'Expand play queue', collapseQueue: 'Collapse play queue', trackCount: '{count} tracks', error: 'Audio playback failed. Try another track.', repeatModes: { off: 'Off', all: 'All', one: 'One' } },
    source: { status: 'Audio unavailable', none: 'This release does not currently include a playable audio source.' },
    lyrics: { title: 'Lyrics', instrumental: 'Instrumental — enjoy the music.', loading: 'Loading lyrics…', loadFailed: 'Lyrics could not be loaded', retry: 'Try again', expand: 'Expand lyrics', collapse: 'Collapse lyrics', backToCurrent: 'Back to current line', unsynced: 'Static lyrics' },
    detail: {
      loadFailed: 'Failed to load music details', retry: 'Reload', noSource: 'No playable audio source', emptyDescription: 'No description yet', tracks: 'Tracks',
      author: { followed: 'Following', follow: 'Follow', directMessage: 'Message', userCenter: 'User center', composeArticle: 'New post', stats: { contents: 'Works', following: 'Following', followers: 'Followers' } },
      comments: { closed: 'Comment creation is currently disabled', title: 'Comments', sortHot: 'Hot', sortLatest: 'Latest', placeholder: 'Share how this music makes you feel...', placeholderGuest: 'Sign in to leave a comment', submit: 'Post', submitting: 'Posting...', empty: 'No comments yet. Share the first thought.', like: 'Like', reply: 'Reply', cancelReply: 'Cancel', replyingTo: 'replying to', replyPlaceholder: 'Reply to {user}:', loadMore: 'Load more comments' },
      recommendations: { title: 'More music', subtitle: 'Continue listening on mobile' }, actions: { like: 'Like', favorite: 'Favorite', comment: 'Comment', download: 'Download', share: 'Share' }, commentItem: { levelBadge: 'LV1' }
    }
  },
  video: {
    detail: {
      loadFailed: 'Failed to load. Please try again later.',
      retry: 'Reload',
      emptyDescription: 'No description yet',
      contentInfo: 'Content info',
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
          contents: 'Works',
          following: 'Following',
          followers: 'Followers'
        }
      },
      comments: {
        closed: 'Comment creation is currently disabled',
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
