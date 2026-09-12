/**
 * Global layout messages: nav rail, topbar, user menu, message center, search, daily check-in.
 * Mirror of [zh-CN/layout](../zh-CN/layout.ts).
 */
export default {
  nav: {
    groups: {
      explore: 'Explore',
      community: 'Community'
    },
    items: {
      home: 'Home',
      video: 'Video',
      music: 'Music',
      gallery: 'Gallery',
      literature: 'Literature',
      games: 'Games',
      discussions: 'Discussions',
      market: 'Market'
    },
    /** Accessible label for the submenu disclosure button; {name} is the parent item. */
    toggleSubmenu: 'Expand or collapse {name} subcategories'
  },
  topbar: {
    searchPlaceholder: 'Search resources, users, or content...',
    adminSearchPlaceholder: 'Search settings...',
    adminSearchEmpty: 'No matching settings',
    checkIn: 'Check in',
    upload: 'Create',
    notifications: 'Notifications',
    returnHome: 'Back to site',
    newWork: 'New work'
  },
  userMenu: {
    account: 'User menu',
    signInRegister: 'Sign in / Register',
    signedOutSubtitle: 'Sync favorites and creator workspace',
    createAccount: 'Create account',
    language: 'Language',
    theme: 'Theme',
    light: 'Light',
    dark: 'Dark',
    system: 'System',
    profile: 'Account settings',
    userHome: 'My profile',
    logout: 'Log out'
  },
  messages: {
    title: 'Messages',
    description: 'Direct messages, system notices and interactions',
    tabs: {
      chats: 'Chats',
      system: 'System',
      interactions: 'Interactions'
    },
    empty: 'No conversations yet',
    loading: 'Loading...',
    placeholder: 'Pick a conversation to start chatting',
    chatEmpty: 'Say hi to start the conversation',
    inputPlaceholder: 'Type a message...',
    send: 'Send',
    online: 'Online',
    offline: 'Offline',
    read: 'Read',
    delivered: 'Sent',
    sending: 'Sending',
    sendFailed: 'Failed',
    back: 'Back to conversations',
    stubComing: 'Coming soon',
    guestHint: 'Sign in to see private messages from your friends',
    guestLogin: 'Sign in',
    notifications: {
      markAll: 'Mark all read',
      empty: 'No notifications yet',
      loadMore: 'Load more',
      types: {
        FORUM_REPLY: 'replied to your topic',
        FORUM_REPLY_CHILD: 'replied to you',
        FORUM_ACCEPT: 'accepted your answer',
        FORUM_TOPIC_APPROVED: 'Your topic was approved',
        FORUM_TOPIC_REJECTED: 'Your topic was rejected',
        FORUM_REPLY_LIKE: 'liked your reply',
        FORUM_MENTION: 'mentioned you in a topic',
        FORUM_TOPIC_SCORED: 'rated your topic',
        FORUM_TOPIC_FEATURED: 'Your topic was featured',
        FORUM_TOPIC_MOVED: 'Your topic was moved to another board',
        FORUM_REPLY_HIGHLIGHTED: 'Your reply was featured',
        ARTICLE_COMMENT_MENTION: 'mentioned you in a comment',
        fallback: 'sent you a notification'
      },
      system: 'System',
      rejectReason: 'Reason: {reason}'
    }
  },
  search: {
    title: 'Search results',
    description: 'Keyword: "{keyword}"',
    descriptionEmpty: 'Enter a keyword to start searching',
    emptyKeyword: 'Type a keyword in the topbar search box',
    empty: 'No matching results',
    viewAll: 'View all {count}',
    pagePrev: 'Previous',
    pageNext: 'Next',
    pageInfo: 'Page {page}/{total} · {count} results',
    tabs: {
      all: 'All',
      video: 'Video',
      music: 'Music',
      gallery: 'Gallery',
      topic: 'Topics',
      user: 'Users'
    }
  },
  checkIn: {
    dailyTitle: 'Daily check-in',
    monthFormat: '{month} check-ins',
    monthNames: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    monthlyProgress: '{signed} / {total}',
    streakDays: '{days}-day streak',
    signedToday: 'Checked in today',
    notSignedYet: 'Not checked in yet',
    signInButton: 'Check in',
    signInButtonReward: 'Check in +{points} pts +{exp} exp',
    signInButtonDisabled: 'Checked in',
    signInButtonGuest: 'Sign in to check in',
    signInSuccess: 'Checked in, +{points} pts +{exp} exp',
    weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    cycleRewardsTitle: 'Cycle rewards',
    dayLabel: 'Day {day}'
  },
  musicPlayer: {
    region: 'Music player',
    nowPlaying: 'Now playing',
    expand: 'Expand player',
    close: 'Collapse player',
    stopAndClose: 'Stop playback and close',
    openDetail: 'Open details of "{title}"'
  }
}
