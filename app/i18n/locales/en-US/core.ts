/**
 * Foundation messages: app meta, common widgets, auth dialog, footer.
 * Mirror of [zh-CN/core](../zh-CN/core.ts); adding a key here requires the same one there.
 */
export default {
  app: {
    name: 'EUFrameNext',
    tagline: 'CONNECT TO THE WORLD OF LOVE'
  },
  common: {
    commentRepliesMore: 'Load more replies ({count} remaining)',
    confirm: 'Confirm',
    confirmTitle: 'Confirm action',
    search: 'Search',
    clearSearch: 'Clear search',
    menu: 'Open menu',
    retry: 'Retry',
    loadFailed: 'Could not load the data. Please try again.',
    loadErrorTitle: 'Unable to load',
    loadErrorHint: 'Please try again shortly.',
    commentSort: 'Comment order',
    userFallback: 'User {id}',
    smilies: {
      picker: 'Smilies',
      preview: '[smiley]',
      categories: {
        classic: 'Classic',
        pony: 'Pony'
      }
    },
    // 评论/回复编辑框的通用工具按钮与未登录引导：论坛与各类作品评论区共用一套，不按内容类型分文案
    commentEditor: {
      attachImage: 'Insert image',
      removeImage: 'Remove this image',
      insertCode: 'Insert code block',
      guestPrefix: 'Please',
      guestLogin: 'sign in',
      guestSuffix: 'to leave a comment'
    },
    commentActions: {
      pinnedBadge: 'Pinned',
      pin: 'Pin',
      unpin: 'Unpin',
      edit: 'Edit',
      edited: 'Edited'
    },
    // 作者账号被封禁后，其帖子、楼层与作品评论原地换成屏蔽提示：论坛与各类作品评论区共用
    bannedAuthor: {
      title: 'Content hidden',
      masked: 'The author has been banned, so this content is hidden automatically.',
      badge: 'Banned',
      moderatorNotice: 'The author has been banned. Other users see a notice instead; you can still read the original because you moderate here.'
    },
    // 老站（WordPress）游客写的评论：署名是他当时填的昵称，没有账号
    legacyGuest: {
      badge: 'Guest',
      hint: 'Left by a guest on the old site, without an account'
    },
    // 购买数量步进器：商品页、购物车、确认订单共用
    quantityStepper: {
      decrease: 'Decrease quantity',
      increase: 'Increase quantity'
    },
    unsavedChanges: {
      title: 'Leave this page?',
      message: 'You have unsaved changes. They will be lost if you leave.',
      stay: 'Keep editing',
      leave: 'Leave anyway'
    },
    close: 'Close',
    cancel: 'Cancel',
    delete: 'Delete',
    moveUp: 'Move up',
    moveDown: 'Move down',
    save: 'Save',
    saving: 'Saving...',
    reset: 'Reset',
    loading: 'Loading...',
    loadingMore: 'Loading...',
    noMoreContent: 'No more content left — try exploring something else~',
    relativeTime: {
      justNow: 'Just now',
      minutes: '{count} min ago',
      hours: '{count} h ago',
      yesterday: 'Yesterday {time}'
    },
    calendarDay: {
      today: 'Today',
      yesterday: 'Yesterday'
    },
    continueLoading: 'Continue loading',
    autoLoadPaused: 'A lot is already loaded, so auto-loading paused',
    pagination: {
      label: 'Pagination',
      prev: 'Previous',
      next: 'Next',
      info: 'Page {page}/{total} · {count} items'
    },
    carousel: {
      pauseAutoplay: 'Pause automatic slide rotation',
      resumeAutoplay: 'Resume automatic slide rotation'
    },
    uploader: {
      pickAvatar: 'Change avatar',
      changeBanner: 'Change banner',
      cropAvatarTitle: 'Crop avatar',
      cropBannerTitle: 'Crop banner'
    },
    cropper: {
      title: 'Adjust image',
      empty: 'Pick an image first',
      processing: 'Processing...',
      confirm: 'Apply',
      failed: 'Could not crop the image',
      stageLabel: 'Image crop area',
      controlsLabel: 'Crop adjustment controls',
      moveUp: 'Move crop up',
      moveDown: 'Move crop down',
      moveLeft: 'Move crop left',
      moveRight: 'Move crop right',
      zoomIn: 'Zoom in',
      zoomOut: 'Zoom out',
      reset: 'Reset crop'
    },
    mediaPlayer: {
      play: 'Play video',
      pause: 'Pause video',
      seek: 'Seek video',
      mute: 'Mute',
      unmute: 'Unmute',
      fullscreen: 'Toggle fullscreen',
      loadFailed: 'Unable to load video',
      retry: 'Retry'
    },
    errors: {
      notLoggedIn: 'Please sign in first',
      requestInProgress: 'Request in progress',
      profileLoadFailed: 'Failed to load user profile',
      profileUpdateFailed: 'Failed to update user profile',
      imageUploadFailed: 'Image upload failed',
      noConversationSelected: 'No conversation selected',
      notLoggedInCannotSendMessage: 'Please sign in to send private messages',
      messageConnectionDisconnected: 'Message connection disconnected'
    }
  },
  auth: {
    close: 'Close',
    account: 'Account',
    modes: {
      login: {
        title: 'Welcome back',
        subtitle: 'Sign in to explore more content'
      },
      register: {
        title: 'Create account',
        subtitle: 'Join to sync favorites, uploads and creator workspace'
      },
      forgotPassword: {
        title: 'Reset password',
        subtitle: 'Enter the email on your account and we will send you a code'
      }
    },
    login: {
      accountPlaceholder: 'Enter email or username',
      passwordPlaceholder: 'Enter password',
      submit: 'Sign in',
      submitting: 'Signing in...',
      noAccount: 'No account yet?',
      registerLink: 'Create one',
      forgotPassword: 'Forgot password?',
      socialDivider: 'Or continue with'
    },
    register: {
      usernamePlaceholder: 'Username ({min}–30 letters, numbers, _ or -)',
      nicknamePlaceholder: 'Display name (optional)',
      emailPlaceholder: 'Enter email',
      passwordPlaceholder: 'Enter password',
      confirmPlaceholder: 'Confirm password',
      submit: 'Create account',
      submitting: 'Creating...'
    },
    reset: {
      emailPlaceholder: 'Enter the email on your account',
      submit: 'Send code',
      submitting: 'Sending...',
      sent: 'If {email} belongs to an account, a code is on its way. It is valid for 10 minutes.',
      changeEmail: 'Use another email',
      passwordPlaceholder: 'Enter a new password',
      reset: 'Reset password',
      resetting: 'Submitting...',
      done: 'Your password has been reset and other devices were signed out. Sign in with the new password.',
      goLogin: 'Sign in',
      unavailable: 'Password recovery is unavailable: this site has not set up mail yet. Please contact the administrator.'
    },
    code: {
      label: 'Verification code',
      placeholder: '6-digit code',
      send: 'Get code',
      sending: 'Sending...',
      resendIn: 'Resend in {seconds}s',
      sent: 'Code sent. Check your inbox (and the spam folder).'
    },
    switches: {
      label: 'Account actions',
      login: 'Back to sign in',
      register: 'Create account',
      reset: 'Forgot password'
    },
    errors: {
      usernameFormat: 'Use {min}–30 letters, numbers, underscores or hyphens for your username',
      loginRequired: 'Enter account and password',
      registerRequired: 'Complete account details',
      passwordMismatch: 'Passwords do not match',
      emailRequired: 'Enter email',
      emailFormat: 'Invalid email format',
      nicknameTooLong: 'Nickname is at most 30 characters',
      passwordTooShort: 'Password needs at least {min} characters',
      passwordTooLong: 'Password is at most 64 characters',
      passwordWeak: 'Password must contain both letters and digits',
      accountTooLong: 'Account is too long',
      codeFormat: 'Enter the 6-digit code from the email'
    },
    socials: {
      qq: 'QQ',
      wechat: 'WeChat',
      weibo: 'Weibo',
      github: 'GitHub',
      unavailable: '{brand} (unavailable)'
    },
    registrationClosed: 'Registration is currently closed',
    qqBind: { title: 'Bind QQ to an existing account', subtitle: 'QQ login does not create accounts. Verify an existing account to continue.', account: 'Username or email', password: 'Password', submit: 'Bind and sign in', submitting: 'Binding...', expired: 'The binding ticket is invalid or expired. Restart QQ login.' },
    qqComplete: { title: 'QQ Sign In' },
    terms: {
      prefix: 'By signing in, you agree to the',
      userAgreement: 'User Agreement',
      connector: 'and',
      privacyPolicy: 'Privacy Policy'
    }
  },
  upload: {
    hint: 'Accepts {formats}, up to {size} each',
    closed: 'Uploading this kind of file is currently disabled',
    rejected: {
      extension: '"{name}" is not a supported format. Accepted: {formats}',
      size: '"{name}" exceeds the {size} limit'
    }
  },
  footer: {
    quote: 'A thought for today',
    nextQuote: 'Another quote',
    copyright: '© EUFrameNext',
    navigation: 'Site information and help',
    about: 'About us',
    terms: 'User agreement',
    privacy: 'Privacy policy',
    contact: 'Contact'
  },
  feedback: {
    success: { default: 'Success' },
    error: { default: 'Something went wrong, please try again later' },
    warning: { default: 'Heads up' },
    info: { default: 'Notice' },
    network: 'Network error. Please check your connection and retry',
    serverError: 'The server is taking a break. Please try again later',
    rateLimited: 'Too many requests. Please slow down and try again',
    loginRequired: 'Please sign in to continue',
    loginExpired: 'Your session has expired, please sign in again',
    forbidden: 'You do not have permission to perform this action',
    actions: {
      followed: 'Followed',
      unfollowed: 'Unfollowed',
      liked: 'Liked',
      unliked: 'Like removed',
      collected: 'Saved to favorites',
      uncollected: 'Removed from favorites',
      commentPosted: 'Comment posted',
      commentPendingReview: 'Comment submitted and awaiting moderation',
      commentFailed: 'Failed to post comment',
      checkInSuccess: 'Checked in · +{exp} EXP +{points} pts',
      passwordChanged: 'Password updated',
      profileSaved: 'Profile saved',
      avatarUpdated: 'Avatar updated',
      bannerUpdated: 'Banner updated',
      loggedIn: 'Welcome back',
      loggedOut: 'Signed out',
      registered: 'Account created. Welcome aboard'
    }
  }
,
  /** Report: shared by articles, topics, replies, comments and users. */
  report: {
    action: 'Report',
    title: 'Report',
    reasonLabel: 'Reason',
    reasons: {
      SPAM: 'Spam or ads',
      ABUSE: 'Harassment or abuse',
      ILLEGAL: 'Illegal content',
      PORN: 'Sexual content',
      OTHER: 'Other'
    },
    targets: {
      ARTICLE: 'Work',
      TOPIC: 'Topic',
      REPLY: 'Reply',
      COMMENT: 'Comment',
      USER: 'User'
    },
    detailPlaceholder: 'Additional details (optional, max 500 chars)',
    submit: 'Submit report',
    cancel: 'Cancel',
    success: 'Report submitted, thank you'
  },
  maintenance: {
    title: 'Under maintenance',
    defaultNotice: '{name} is helping tidy up content and upgrade services. Please check back soon.',
    signTitle: 'Paused',
    signSubtitle: 'Back soon',
    mascotLabel: 'Site guide {name}',
    mascotTap: 'Still tuning things up — hang tight!',
    stillActive: 'Still under maintenance, please check back in a moment',
    retry: 'Try again',
    checking: 'Checking…',
    adminBanner: 'Maintenance mode is active. Only administrators can browse the site',
    manageLink: 'Manage'
  },
  setup: {
    pageTitle: 'Site Setup Wizard',
    title: 'Initialize Your Site',
    subtitle: 'Create the first super-administrator account and configure basic site branding. Foundational policy documents will be seeded automatically.',
    alreadyInitializedTitle: 'Site Already Initialized',
    alreadyInitializedDesc: 'An active super-administrator already exists, so one-time setup is locked. Sign in to the admin console to manage settings.',
    enterAdmin: 'Open Admin Console',
    enterHome: 'Back to Home',
    sections: {
      site: 'Site Branding',
      admin: 'Super Administrator'
    },
    fields: {
      siteName: 'Site Name',
      siteUrl: 'Site URL',
      slogan: 'Tagline',
      username: 'Admin Username',
      nickname: 'Display Name',
      email: 'Admin Email',
      password: 'Password',
      confirmPassword: 'Confirm Password'
    },
    placeholders: {
      siteName: 'e.g. Starlight Creative Hub',
      siteUrl: 'https://example.com',
      slogan: 'A short tagline describing your community',
      nickname: 'Optional display name',
      password: 'At least {min} chars with letters and numbers'
    },
    errors: {
      siteNameRequired: 'Please enter a site name',
      passwordMismatch: 'Passwords do not match'
    },
    seedDocsHint: 'Editable About, Privacy Policy, and Terms of Service pages will be created automatically.',
    submit: 'Initialize & Open Admin',
    submitting: 'Initializing…',
    successToast: 'Site initialized successfully. Welcome to the admin console'
  },
  sharePoster: {
    trigger: 'Share',
    dialogTitle: 'Share & Poster',
    themeLabel: 'Poster style',
    themeLight: 'Light',
    themeDark: 'Dark',
    generating: 'Rendering HD poster…',
    generateFailed: 'Failed to generate poster. You can still share via link.',
    retry: 'Retry',
    download: 'Save poster',
    copyImage: 'Copy image',
    copyLink: 'Copy link',
    nativeShare: 'Share…',
    scanHint: 'Scan QR code to view details',
    anonymousAuthor: 'Creator',
    attributeTag: '{name}: {value}',
    emptyExcerpt: 'Scan the QR code to view the full content.',
    copiedImage: 'Poster copied to clipboard',
    copyImageUnsupported: 'Clipboard image copy is unavailable; saving poster instead',
    copiedLink: 'Share link copied to clipboard',
    copyLinkFailed: 'Could not copy link. Please copy the page URL from the address bar.',
    savedPoster: 'HD share poster saved'
  },
  errorPage: {
    brandName: 'EUFrame NEXT',
    statusLabel: 'Error {code}',
    notFound: {
      eyebrow: 'Page not found',
      title: 'We could not find that page',
      description: 'The page you are looking for does not exist, was moved, or the link may be outdated.',
      hint: 'Head back home to keep exploring, or jump straight into Search or the Help Center.'
    },
    forbidden: {
      eyebrow: 'Access restricted',
      title: 'You do not have permission to view this page',
      description: 'Your current account does not have access to this page or resource.',
      hint: 'Check that you are signed in with the right account, or visit the Help Center for guidance.'
    },
    serverError: {
      eyebrow: 'Service temporarily unavailable',
      title: 'Something went wrong on our side',
      description: 'We ran into a temporary server issue while loading this page. Please try again shortly.',
      hint: 'If retrying does not resolve it, you can return home or check the Help Center.'
    },
    generic: {
      eyebrow: 'Request error',
      title: 'Unable to open this page right now',
      description: 'An unexpected error occurred while handling your request. Please try again.',
      hint: 'Try reloading this page, or return home to navigate from the start.'
    },
    actions: {
      returnHome: 'Return Home',
      tryAgain: 'Try Again',
      search: 'Search',
      helpCenter: 'Help Center'
    }
  }
}
