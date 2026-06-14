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
    }
  },
  topbar: {
    searchPlaceholder: 'Search resources, users, or content...',
    adminSearchPlaceholder: 'Search settings...',
    adminSearchEmpty: 'No matching settings',
    checkIn: 'Check in',
    upload: 'Upload',
    notifications: 'Notifications'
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
    guestLogin: 'Sign in'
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
  }
}
