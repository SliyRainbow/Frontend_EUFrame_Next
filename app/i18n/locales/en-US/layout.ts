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
    toggleSubmenu: 'Expand or collapse {name} subcategories',
    /** Sidebar collapse toggle: doubles as tooltip and accessible name, flips with state. */
    collapseSidebar: 'Collapse sidebar',
    expandSidebar: 'Expand sidebar'
  },
  topbar: {
    clearSearch: 'Clear search',
    searchPlaceholder: 'Search resources, users, or content...',
    // Inside the market this box searches products, so say so
    mallSearchPlaceholder: 'Search products...',
    adminSearchPlaceholder: 'Search settings...',
    adminSearchEmpty: 'No matching settings',
    checkIn: 'Check in',
    upload: 'Create',
    notifications: 'Notifications',
    cart: 'Cart',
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
    customizeTheme: 'Customize theme',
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
    loadMore: 'Load more conversations',
    loadEarlier: 'Load earlier messages',
    loadFailed: 'Messages could not be loaded. Please try again.',
    loading: 'Loading...',
    placeholder: 'Pick a conversation to start chatting',
    chatEmpty: 'Say hi to start the conversation',
    inputPlaceholder: 'Type a message...',
    send: 'Send',
    online: 'Online',
    connectionReady: 'Messaging connected',
    connectionLost: 'Messaging disconnected',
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
        CONTENT_APPROVED: 'Your work was approved and is now public',
        CONTENT_REJECTED: 'Your work was not approved; you can fix it and submit again',
        CONTENT_REVISION_APPROVED: 'Your changes were approved; the live version is updated',
        CONTENT_REVISION_REJECTED: 'Your changes were not approved; the live version is unchanged',
        CONTENT_TAKEN_DOWN: 'Your work was taken down; you can fix it and submit again',
        CONTENT_DELETED: 'Your work was deleted by a moderator',
        COMMENT_DELETED: 'Your comment was removed by a moderator',
        // Orders and refunds: MERCHANT_* go to the shop owner and open the merchant center; the rest go to buyers
        MERCHANT_ORDER_PAID: 'A buyer paid — please ship soon',
        MERCHANT_ORDER_COMPLETED: 'An order was completed',
        MERCHANT_AFTER_SALE_REQUESTED: 'A buyer asked for a refund — please answer within 48 hours',
        MERCHANT_AFTER_SALE_RETURN_SHIPPED: 'A buyer sent a return — confirm once it arrives',
        ORDER_SHIPPED: 'Your order has shipped',
        ORDER_TIMEOUT_CANCELLED: 'Your order was not paid in time and was cancelled',
        ORDER_AUTO_CONFIRMED: 'Your order passed its confirmation window, so receipt was confirmed for you',
        ORDER_PAYMENT_UNAPPLIED: 'We received a payment after your order could no longer be paid; it was not applied and will be returned the way you paid',
        ORDER_PAYMENT_RETURNED: 'The payment that was not applied has been returned the way you paid',
        AFTER_SALE_APPROVED: 'The seller agreed to your return — please send the item back',
        AFTER_SALE_REJECTED: 'The seller declined your refund request; you can ask the platform to step in',
        AFTER_SALE_CLOSED: 'Your refund request was closed',
        ORDER_REFUNDED: 'Your refund went back the way you paid',
        MERCHANT_WITHDRAWAL_PAID: 'Your withdrawal has been paid out; watch for it to arrive',
        MERCHANT_WITHDRAWAL_REJECTED: 'Your withdrawal was rejected; the money is available again',
        fallback: 'sent you a notification'
      },
      system: 'System',
      rejectReason: 'Reason: {reason}',
      reason: 'Reason: {reason}',
      // Facts carried by order notifications
      orderNo: 'Order {no}',
      withdrawalNo: 'Withdrawal {no}',
      tracking: 'Tracking: {carrier} {trackingNo}',
      amount: 'Amount: ¥{amount}',
      points: 'Points: {points}',
      tradeNo: 'Payment reference: {tradeNo}',
      paymentReference: 'Payout reference: {reference}',
      refusal: 'Reason: {note}',
      note: 'Note: {note}'
    }
  },
  search: {
    title: 'Search results',
    description: 'Keyword: "{keyword}"',
    descriptionEmpty: 'Enter a keyword to start searching',
    emptyKeyword: 'Type a keyword in the topbar search box',
    empty: 'No matching results',
    loadFailed: 'Search could not be completed. Please try again.',
    pagePrev: 'Previous',
    pageNext: 'Next',
    pageInfo: 'Page {page}/{total} · {count} results',
    tabs: {
      all: 'All',
      video: 'Video',
      music: 'Music',
      literature: 'Literature',
      gallery: 'Gallery',
      game: 'Games',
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
    collapse: 'Tuck to the side',
    openFull: 'Open "{title}" in the full-screen player',
    close: 'Close the full-screen player',
    viewWork: 'View the release',
    stopAndClose: 'Stop playback and close'
  }
}
