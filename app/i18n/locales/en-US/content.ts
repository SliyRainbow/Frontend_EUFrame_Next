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
    gallery:    { title: 'Gallery',     description: 'A picture says more than words, share what you see', shelves: { popular: { title: 'Featured Gallery', subtitle: 'Curated visual art and community favorites', viewWork: 'View Gallery', empty: 'No featured galleries yet' }, trending: { title: 'Trending Art', subtitle: 'Discover the most popular illustrations and collections' } }, sections: { allGenres: 'All', explore: 'Explore Galleries', exploreSubtext: 'Browse all image collections and art created by the community' } },
    music:      { title: 'Music', description: 'Sounds across genres, every note resonates', emptyAll: 'No music has been published yet', viewAll: 'View all', fallback: { artist: 'Unknown artist', single: 'Single', untitled: 'Untitled track' }, shelves: { popular: { title: 'Popular', subtitle: 'The music getting the most community attention', empty: 'No popular music yet', error: 'Popular music could not be loaded' }, latest: { title: 'Latest', subtitle: 'Freshly published tracks and releases', empty: 'No recent music yet', error: 'Latest music could not be loaded' }, random: { title: 'Random Recommendation', subtitle: 'A fresh set of music for your next listen', shuffle: 'Shuffle', loading: 'Shuffling…', empty: 'No recommendations are available', error: 'Recommendations could not be refreshed. Your previous set is unchanged.', retry: 'Try again' } }, collections: { back: 'Back to Music', navigation: 'Music list categories', loadFailed: 'The music list could not be loaded. Please try again.', loadMoreFailed: 'More music could not be loaded', retry: 'Try again', popular: { tab: 'Popular', title: 'Popular Music', description: 'The music getting the most community attention', empty: 'No popular music yet' }, latest: { tab: 'Latest', title: 'Latest Music', description: 'Freshly published tracks and releases', empty: 'No recent music yet' } } },
    games:      { title: 'Games',       description: 'Discover great games and share your highlights', shelves: { popular: { title: 'Featured Games', subtitle: 'Games drawing the most community attention right now', ranking: 'Popular chart', featuredLabel: 'Featured now', otherSelections: 'More featured games', previous: 'Previous game', next: 'Next game', selectGame: 'Switch to {title}', empty: 'No popular games yet', error: 'Popular games could not be loaded' } }, sections: { latest: 'Recently added', latestSubtext: 'Recently published and collected game resources', loadFailed: 'The game list could not be loaded. Please try again.', retry: 'Try again', empty: 'No games have been published yet' } },
    literature: { title: 'Literature',  description: 'From short stories to long sagas, dive into reading', readingMinutes: '{count} min', metrics: { words: 'Length', readingTime: 'Reading time', views: 'Reads', likes: 'Likes' }, shelves: { popular: { title: 'Popular Reads', subtitle: 'Choose your next read from covers, excerpts, and reader interest', ranking: 'Reader chart', previous: 'Previous work', next: 'Next work', selectBook: 'Switch to {title}', empty: 'No popular literature yet', error: 'Popular literature could not be loaded' } }, sections: { latest: 'Latest works', latestSubtext: 'Freshly published stories, short works, and long reads', loadFailed: 'The literature list could not be loaded. Please try again.', retry: 'Try again', empty: 'No literature has been published yet' } },
    community:  { title: 'Discussions', description: 'Speak your mind here',                          tabs: { follow: 'Following' } },
    market:     { title: 'Market',      description: 'Curated goods, take what you love home',        tabs: { new: 'New', sale: 'Sale' }, soldCount: 'Sold {count}' }
  },
  recommendations: { title: 'More content', subtitle: 'Keep exploring popular videos and music' },
  download: {
    dialog: {
      title: 'Download resources', empty: 'No downloadable resources.',
      selectAll: 'Select all', selectNone: 'Clear', selectedCount: '{count} selected',
      cancel: 'Cancel', confirm: 'Download selected', downloading: 'Downloading…'
    },
    feedback: { started: 'Started downloading the selected resources' },
    groups: { video: 'Video files', audio: 'Audio files', image: 'Images', cover: 'Cover', poster: 'Posters', subtitle: 'Subtitles', lyrics: 'Lyrics', archive: 'Game packages' },
    resource: { video: 'Video file', audio: 'Audio file', image: 'Image', cover: 'Cover', poster: 'Poster', subtitle: 'Subtitle', lyrics: 'Lyrics', archive: 'Game package' }
  },
  taxonomy: {
    allCategories: 'All',
    emptyInCategory: 'No content in this category',
    breadcrumbLabel: 'Breadcrumb',
    seoTitle: '{name} · {section}',
    popularInCategory: 'Popular in this category',
    latestInCategory: 'Latest'
  },
  ratingGate: {
    title: 'This content is age-restricted',
    guestHint: 'The rating of this work is above what guests can browse. Sign in to view more rated content.',
    memberHint: 'The rating of this work is above your current viewing level. Contact an administrator to request a content access pass.',
    login: 'Sign in to view'
  },
  uploader: {
    status: { idle: 'Waiting', initializing: 'Preparing', uploading: 'Uploading', paused: 'Paused', completing: 'Processing', completed: 'Upload complete', canceling: 'Canceling', canceled: 'Canceled', failed: 'Upload failed' },
    actions: { pause: 'Pause', resume: 'Resume', retry: 'Try again', cancel: 'Cancel', remove: 'Remove', selectFile: 'Select file' },
    recovery: { title: 'Pending uploads', selectSameFile: 'Select the same file again to resume uploading', fileMismatch: 'The selected file does not match the pending upload', expired: 'The upload session has expired' },
    errors: { create: 'Could not create the upload session', part: 'A file part could not be uploaded', complete: 'Could not complete the upload', cancel: 'Could not cancel the upload', timeout: 'Timed out while processing the media' }
  },
  user: {
    fallbackName: 'User {id}',
    emptyBio: 'This user has not filled in a bio yet'
  },
  literature: {
    detail: {
      type: 'Literature', words: 'Words', readingTime: 'Reading time', minutes: 'About {count} min', reads: 'Reads', likes: 'Likes',
      notFound: 'This literary work does not exist', loadFailed: 'The literary work could not be loaded', retry: 'Reload', emptyBody: 'The author has not published the main text yet.',
      readingInfo: 'Reading information', readingInfoDescription: 'About {words} words, with an estimated reading time of {minutes} minutes.', updatedAt: 'Last updated {date}',
      author: { followed: 'Following', follow: 'Follow', directMessage: 'Message', userCenter: 'Account', composeArticle: 'Publish', stats: { contents: 'Works', following: 'Following', followers: 'Followers' } },
      comments: { closed: 'Comment creation is currently disabled', title: 'Reader comments', sortHot: 'Popular', sortLatest: 'Latest', placeholder: 'Share your thoughts on this work…', placeholderGuest: 'Sign in to comment', submit: 'Post', submitting: 'Posting…', empty: 'No reader comments yet. Be the first to share your thoughts.', like: 'Like', reply: 'Reply', cancelReply: 'Cancel', replyingTo: 'Replying to', replyPlaceholder: 'Reply to {user}:', loadMore: 'Load more comments' },
      actions: { like: 'Like', favorite: 'Save', comment: 'Comment', share: 'Share' },
      commentItem: { levelBadge: 'LV1' }
    }
  },
  game: {
    detail: {
      type: 'Game resource', developer: 'Developer', engine: 'Engine', views: 'Views', likes: 'Likes', unknown: 'Not provided',
      notFound: 'This game resource does not exist', loadFailed: 'The game details could not be loaded', retry: 'Reload', emptyBody: 'The publisher has not added a game description yet.',
      descriptionTitle: 'About this game', infoTitle: 'Resource information', releaseDate: 'Release date', packageCount: 'Packages', updatedAt: 'Last updated {date}',
      packages: { title: 'Get the game', count: '{count} packages available', download: 'Download', downloadPlatform: 'Download for {platform}', empty: 'The publisher has not provided a downloadable package.', notice: 'Check the platform and architecture before downloading, and only run files from publishers you trust.' },
      platforms: { WINDOWS: 'Windows', MACOS: 'macOS', LINUX: 'Linux', ANDROID: 'Android', IOS: 'iOS', WEB: 'Web', OTHER: 'Other' },
      author: { followed: 'Following', follow: 'Follow', directMessage: 'Message', userCenter: 'Account', composeArticle: 'Publish', stats: { contents: 'Works', following: 'Following', followers: 'Followers' } },
      comments: { closed: 'Comment creation is currently disabled', title: 'Player comments', sortHot: 'Popular', sortLatest: 'Latest', placeholder: 'Share your experience with this game…', placeholderGuest: 'Sign in to comment', submit: 'Post', submitting: 'Posting…', empty: 'No player comments yet. Share the first experience.', like: 'Like', reply: 'Reply', cancelReply: 'Cancel', replyingTo: 'Replying to', replyPlaceholder: 'Reply to {user}:', loadMore: 'Load more comments' },
      actions: { like: 'Like', favorite: 'Save', comment: 'Comment', download: 'Download', share: 'Share' },
      commentItem: { levelBadge: 'LV1' }
    }
  },
  gallery: {
    detail: {
      type: 'Gallery work', images: 'Images', views: 'Views', likes: 'Likes',
      notFound: 'This gallery does not exist', loadFailed: 'The gallery could not be loaded', retry: 'Reload',
      emptyImages: 'The publisher has not added any browsable images.', emptyBody: 'The publisher has not added a description yet.', descriptionTitle: 'About this work',
      infoTitle: 'Gallery information', layout: 'Layout', updatedAt: 'Last updated {date}',
      layouts: { MASONRY: 'Masonry', GRID: 'Grid', SLIDESHOW: 'Slideshow' },
      openImage: 'Open image {number}', previous: 'Previous image', next: 'Next image', close: 'Close', loadMoreImages: 'Show {remaining} more images',
      author: { followed: 'Following', follow: 'Follow', directMessage: 'Message', userCenter: 'Account', composeArticle: 'Publish', stats: { contents: 'Works', following: 'Following', followers: 'Followers' } },
      comments: { closed: 'Comment creation is currently disabled', title: 'Comments', sortHot: 'Popular', sortLatest: 'Latest', placeholder: 'Share your thoughts on this collection…', placeholderGuest: 'Sign in to comment', submit: 'Post', submitting: 'Posting…', empty: 'No comments yet. Share the first thought.', like: 'Like', reply: 'Reply', cancelReply: 'Cancel', replyingTo: 'Replying to', replyPlaceholder: 'Reply to {user}:', loadMore: 'Load more comments' },
      recommendations: { title: 'Recommended', subtitle: 'Discover more works on mobile' },
      actions: { like: 'Like', favorite: 'Save', comment: 'Comment', share: 'Share' },
      commentItem: { levelBadge: 'LV1' }
    }
  },
  music: {
    metadata: { views: 'views', likes: 'likes' },
    player: { previous: 'Previous', next: 'Next', play: 'Play', pause: 'Pause', seek: 'Playback position', volume: 'Volume', repeat: 'Repeat mode', mute: 'Mute', unmute: 'Unmute', switchToLyrics: 'Show scrolling lyrics', switchToRecord: 'Show record and track information', queue: 'Play queue', expandQueue: 'Expand play queue', collapseQueue: 'Collapse play queue', trackCount: '{count} tracks', error: 'Audio playback failed. Try another track.', repeatModes: { off: 'Off', all: 'All', one: 'One' } },
    source: { status: 'Audio unavailable', none: 'This release does not currently include a playable audio source.' },
    lyrics: { title: 'Lyrics', instrumental: 'Instrumental — enjoy the music.', instrumentalSubtitle: 'Immerse in pure melodies', loading: 'Loading lyrics…', loadFailed: 'Lyrics could not be loaded', retry: 'Try again', expand: 'Expand lyrics', collapse: 'Collapse lyrics', backToCurrent: 'Back to current line', unsynced: 'Static lyrics' },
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
  },
  creator: {
    brand: 'Creator Center',
    nav: {
      mobileLabel: 'Creator Center pages',
      groups: { workspace: 'Creator workspace', site: 'Site' },
      items: { home: 'Creator home', content: 'Works', topics: 'My topics', data: 'Analytics', new: 'New work', returnHome: 'Back to site' }
    },
    common: { notAvailable: 'Not available' },
    publish: { VIDEO: 'Publish video', MUSIC: 'Publish music', FORUM: 'New topic' },
    metrics: { views: 'Views', likes: 'Likes', comments: 'Comments', favorites: 'Favorites' },
    dashboard: {
      seoTitle: 'Creator Home', seoDescription: 'Review work statuses, cumulative metrics, and tasks.', title: 'Creator Home', updatedAt: 'Updated {date}', publishVideo: 'Publish video', publishMusic: 'Publish music', loadFailed: 'Creator data could not be loaded. Please try again.', viewAll: 'View all', workCount: '{count} works managed',
      summary: { published: 'Published', inReview: 'In review', toImprove: 'Needs work', views: 'Cumulative work views', likes: 'Cumulative likes' },
      onboarding: { title: 'Publish your first work', description: 'Choose video or music, complete the details and media, then submit it for review.', action: 'Create work' },
      recent: { title: 'Recent works', empty: 'No recent works' },
      top: { title: 'Top 5 works', empty: 'Published works will be ranked here' },
      pending: { title: 'Needs attention', empty: 'No works need attention' },
      quick: { title: 'Quick actions' }
    },
    works: {
      seoTitle: 'Works', title: 'Works', description: 'Manage all works by type, status, and performance', loadFailed: 'Your works could not be loaded. Please try again.', emptyTitle: 'No matching works', emptyDescription: 'Adjust the filters or create a new work.',
      filters: { type: 'Content type', status: 'Status', sort: 'Sort', allTypes: 'All types', allStatuses: 'All statuses' },
      sort: { UPDATED: 'Recently updated', VIEWS: 'Most viewed', LIKES: 'Most liked' },
      columns: { work: 'Work', status: 'Status', updated: 'Updated', action: 'Action' },
      actions: { continueEditing: 'Continue editing', view: 'View' }
    },
    data: {
      seoTitle: 'Analytics', title: 'Analytics', description: 'Cumulative metrics and rankings for your published works', loadFailed: 'Analytics could not be loaded. Please try again.',
      types: { title: 'Published by type', publishedTotal: '{count} published works' },
      top: { title: 'Top works', description: 'Ranked by cumulative work views', empty: 'No works are available to rank' },
      methodology: { title: 'Metric definitions', description: 'Views, likes, comments, and favorites are cumulative values from the current work statistics projection. Views are not validated plays; comments count creations; favorites do not represent unique users.' }
    },
    list: {
      seoTitle: 'Creator Center', seoDescription: 'Manage your video and music works.', title: 'Creator Center', description: 'Manage published works and create video or music content', filters: 'Filter by content type',
      filter: { ALL: 'All', VIDEO: 'Video', MUSIC: 'Music' }, loadFailed: 'Your works could not be loaded. Please try again.', noSummary: 'No summary', emptyTitle: 'No works yet', emptyDescription: 'Choose video or music to create your first work.'
    },
    new: { seoTitle: 'New Work', seoDescription: 'Create a video or music draft.', title: 'Choose a content type', description: 'The content type cannot be changed after creation. Choose the structure for this work.' },
    edit: { seoTitle: 'Edit Work', seoDescription: 'Edit a video or music draft.', loadFailed: 'Editable content could not be loaded' },
    actions: { new: 'New work', edit: 'Edit', retry: 'Try again', back: 'Back to Creator Center', changeType: 'Choose another content type', save: 'Save draft', saving: 'Saving', submit: 'Submit for review', submitting: 'Submitting', reload: 'Load latest version' },
    status: { DRAFT: 'Draft', IN_REVIEW: 'In review', REJECTED: 'Rejected', PUBLISHED: 'Published', ARCHIVED: 'Archived' },
    types: {
      VIDEO: { label: 'Video', description: 'Arrange video episodes, posters, and previews in order' },
      MUSIC: { label: 'Music', description: 'Edit release metadata and arrange tracks by disc and track number' },
      FORUM: { label: 'Topic', description: 'Start a discussion or question in the community' }
    },
    visibility: { PUBLIC: 'Public', MEMBERS_ONLY: 'Members only', PRIVATE: 'Private', UNLISTED: 'Unlisted' },
    rating: { GENERAL: 'General', TEEN: 'Teen', MATURE: 'Mature', ADULT: 'Adults only' },
    editor: {
      newTitle: 'New work', editTitle: 'Edit work', commonSection: 'Basic information', requiredHint: 'The title and primary media file are required. Drafts also receive basic format validation.', title: 'Title', titlePlaceholder: 'Enter a work title', summary: 'Summary', summaryPlaceholder: 'Briefly describe the work', body: 'Body', bodyPlaceholder: 'Start writing the body…', coverAsset: 'Work cover', attachUpload: 'Upload media', visibility: 'Visibility', rating: 'Content rating', category: 'Categories', tags: 'Tags', tagsPlaceholder: 'Enter a tag and press Enter', addTag: 'Add tag', removeTag: 'Remove tag {tag}', moveUp: 'Move up', moveDown: 'Move down', unsaved: 'Unsaved changes', saved: 'All changes saved', conflict: 'This work was updated elsewhere. Load the latest server version to avoid overwriting it.',
      richText: {
        toolbar: 'Body formatting toolbar', editableLabel: 'Body editor', loading: 'Loading rich text editor', paragraph: 'Paragraph', heading1: 'Heading 1', heading2: 'Heading 2', heading3: 'Heading 3', bold: 'Bold', italic: 'Italic', underline: 'Underline', strike: 'Strikethrough', bulletList: 'Bulleted list', orderedList: 'Numbered list', blockquote: 'Block quote', code: 'Inline code', link: 'Link', undo: 'Undo', redo: 'Redo', linkPanel: 'Link settings', linkUrl: 'Link URL', linkPlaceholder: 'https://example.com', applyLink: 'Apply link', removeLink: 'Remove link', closeLink: 'Close link settings', characterCount: '{count} / {max} characters', limitReached: 'The body cannot exceed {max} characters. This change was not applied.', mention: 'Mention someone', mentionSearch: 'Search users', mentionSearching: 'Searching…', mentionEmpty: 'No matching users'
      }
    },
    mediaAsset: {
      upload: 'Upload', chooseLibrary: 'Choose from library', replaceUpload: 'Replace by upload', replaceLibrary: 'Replace from library', remove: 'Remove', restoring: 'Restoring media details', restoreFailed: 'This media could not be restored. Choose or upload another file.', previewLoading: 'Loading preview', previewFailed: 'Preview unavailable', libraryTitle: 'Media library', libraryLoading: 'Loading', libraryFailed: 'The media library could not be loaded', libraryEmpty: 'No media is available', retry: 'Try again', loadMore: 'Load more', select: 'Select',
      kind: { IMAGE: 'Image', VIDEO: 'Video', AUDIO: 'Audio', SUBTITLE: 'Subtitle', LYRICS: 'Lyrics' }
    },
    video: {
      section: 'Video episodes', description: 'Arrange episodes in playback order. At least one episode is required for review.', addEpisode: 'Add episode', episodeNumber: 'Episode {number}', episodeTitle: 'Episode title', videoAsset: 'Video file', posterAsset: 'Episode poster', preview: 'Allow as a free preview', removeEpisode: 'Remove episode', empty: 'Add the first video episode'
    },
    music: {
      section: 'Release and tracks', description: 'Maintain release metadata and track order. At least one track is required for review.', addTrack: 'Add track', albumTitle: 'Release title', albumArtist: 'Release artist', releaseDate: 'Release date', trackNumberLabel: 'Track {number}', trackTitle: 'Track title', artist: 'Artist', discNumber: 'Disc', trackNumber: 'Track', audioAsset: 'Audio file', coverAsset: 'Track cover', lyricsOptional: 'Lyrics (optional)', lyricsDeferred: 'Lyrics text and files can be added later without blocking the main workflow.', removeTrack: 'Remove track', empty: 'Add the first music track'
    },
    validation: { formInvalid: 'Check required fields, media files, and ordering numbers, then try again.', required: 'Complete the required field.', invalid: 'The input format is invalid.', too_long: 'The content exceeds the allowed length.', too_many: 'There are too many items.', duplicate: 'A duplicate item exists.' }
  }
}
