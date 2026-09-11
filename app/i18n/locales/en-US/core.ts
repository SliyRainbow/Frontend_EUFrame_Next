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
    menu: 'Open menu',
    smilies: {
      picker: 'Smilies',
      preview: '[smiley]'
    },
    // 评论/回复编辑框的通用工具按钮：论坛与各类作品评论区共用一套，不按内容类型分文案
    commentEditor: {
      attachImage: 'Insert image',
      removeImage: 'Remove this image',
      insertCode: 'Insert code block'
    },
    close: 'Close',
    cancel: 'Cancel',
    save: 'Save',
    saving: 'Saving...',
    reset: 'Reset',
    loading: 'Loading...',
    loadingMore: 'Loading...',
    noMoreContent: 'No more content',
    pagination: {
      prev: 'Previous',
      next: 'Next',
      info: 'Page {page}/{total} · {count} items'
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
      confirm: 'Apply'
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
        subtitle: 'Enter your email and we will send a reset link'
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
      nicknamePlaceholder: 'Enter nickname',
      emailPlaceholder: 'Enter email',
      passwordPlaceholder: 'Enter password',
      confirmPlaceholder: 'Confirm password',
      submit: 'Create account',
      submitting: 'Creating...'
    },
    reset: {
      emailPlaceholder: 'Enter email',
      submit: 'Send reset email',
      submitting: 'Sending...',
      delivered: 'Reset email sent'
    },
    switches: {
      login: 'Back to sign in',
      register: 'Create account',
      reset: 'Forgot password'
    },
    errors: {
      loginRequired: 'Enter account and password',
      registerRequired: 'Complete account details',
      passwordMismatch: 'Passwords do not match',
      emailRequired: 'Enter email',
      emailFormat: 'Invalid email format',
      nicknameTooLong: 'Nickname is at most 30 characters',
      passwordTooShort: 'Password needs at least 8 characters',
      passwordTooLong: 'Password is at most 64 characters',
      passwordWeak: 'Password must contain both letters and digits',
      accountTooLong: 'Account is too long',
      uploadType: 'Unsupported file type. Choose JPG / PNG / WebP / GIF',
      uploadSize: 'File exceeds the {max}MB limit'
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
    terms: {
      prefix: 'By signing in, you agree to the',
      userAgreement: 'User Agreement',
      connector: 'and',
      privacyPolicy: 'Privacy Policy'
    }
  },
  footer: {
    copyright: '© EUFrameNext',
    terms: 'Terms',
    privacy: 'Privacy',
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
      commentFailed: 'Failed to post comment',
      checkInSuccess: 'Checked in · +{exp} EXP +{points} pts',
      passwordChanged: 'Password updated',
      profileSaved: 'Profile saved',
      avatarUpdated: 'Avatar updated',
      bannerUpdated: 'Banner updated',
      loggedIn: 'Welcome back',
      loggedOut: 'Signed out',
      registered: 'Account created. Welcome aboard',
      passwordResetSent: 'Reset email sent. Please check your inbox'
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
  }
}
