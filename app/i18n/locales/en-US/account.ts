/**
 * Account center + public profile messages.
 * Mirror of [zh-CN/account](../zh-CN/account.ts).
 */
export default {
  account: {
    // The mobile button that goes back from a sub page to the account center hub
    title: 'Account center',
    sidebarLabel: 'Account overview and navigation',
    greeting: 'Manage your profile, security and growth',
    greetingNamed: 'Hi, {name}',
    menu: {
      wallet: 'My assets',
      growth: 'My level',
      contentPass: 'Content access',
      contentPassShort: 'Access',
      appearance: 'Decorations',
      appearanceShort: 'Decor',
      orders: 'Orders & returns',
      ordersShort: 'Orders',
      browsing: 'History & recommendations',
      settings: 'Account settings',
      merchant: 'Become a merchant'
    },
    // Tabs at the top of the main area for the pages grouped under one menu item
    tabs: {
      decorations: 'My decorations',
      theme: 'Theme',
      decorationShop: 'Decoration shop',
      orders: 'My orders',
      afterSales: 'Returns & refunds',
      history: 'History',
      recommendation: 'Recommendations',
      profile: 'Profile',
      privacy: 'Privacy',
      security: 'Security',
      moderation: 'Reports & sanctions',
      addresses: 'Addresses'
    },
    privacy: {
      description: 'Choose what other people can see on your profile.',
      collectionPublic: 'Make my favorites public',
      collectionPublicHint: 'Share work favorites. Topic and product favorites remain private.',
      followingListPublic: 'Make my following list public',
      followingListPublicHint: 'Let others see who you follow.',
      followerListPublic: 'Make my followers list public',
      followerListPublicHint: 'Let others see who follows you.',
      birthdayPublic: 'Show my birthday',
      birthdayPublicHint: 'Only the month and day are shown, never the year.',
      profileVisibility: 'Social profile visibility',
      directMessagePolicy: 'Who can message me',
      directMessageOptions: {
        ALL: 'Everyone',
        FOLLOWING_ONLY: 'People I follow (or existing chats)',
        MUTUAL_FOLLOW: 'Mutual followers only',
        NONE: 'No direct messages (staff notices only)'
      },
      blockedUsersTitle: 'Blocked users',
      blockedUsersHint: 'Blocked users cannot send you private messages.',
      unblock: 'Unblock',
      notificationPreferencesTitle: 'Notification mute preferences',
      notificationPreferencesHint: 'Mute notification types you do not want to receive. Previously received notifications remain readable.',
      muteReplies: 'Mute replies & comments',
      muteRepliesHint: 'Stop receiving notifications for topic replies and work comments.',
      muteMentions: 'Mute mentions',
      muteMentionsHint: 'Stop receiving notifications when someone mentions you in topics or comments.',
      muteLikes: 'Mute likes',
      muteLikesHint: 'Stop receiving notifications when someone likes your reply.',
      muteSystem: 'Mute non-critical system alerts',
      muteSystemHint: 'Mute routine community and content status alerts. Critical moderation, sanction, security, account, and order/refund alerts always remain enabled and cannot be muted.',
      notificationPreferencesSaved: 'Notification preferences saved',
      notificationPreferencesLoadFailed: 'Could not load notification preferences. Please retry.',
      notificationPreferencesSaveFailed: 'Could not save notification preferences. Your previous setting has been restored.',
      saved: 'Privacy settings saved', loadFailed: 'Some privacy settings could not be loaded. Please retry.',
      saveFailed: 'Could not save. Your previous setting has been restored.'
    },
    moderation: {
      title: 'Reports & sanctions',
      description: 'Track your submitted reports, review account sanctions, and submit appeals.',
      tabs: {
        reports: 'My reports',
        sanctions: 'Sanctions & appeals'
      },
      reports: {
        filterLabel: 'Filter by status',
        filters: {
          ALL: 'All',
          OPEN: 'Pending',
          RESOLVED: 'Resolved',
          DISMISSED: 'Dismissed'
        },
        status: {
          OPEN: 'Pending',
          RESOLVED: 'Resolved',
          DISMISSED: 'Dismissed'
        },
        targetMissing: 'Reported content is no longer available',
        targetFallback: '{type} #{id}',
        viewTarget: 'View target',
        reasonPrefix: 'Reason: {reason}',
        detailPrefix: 'Details: {detail}',
        handleNoteLabel: 'Disposition note',
        submittedAt: 'Submitted {time}',
        handledAt: 'Handled {time}',
        empty: 'No reports yet',
        emptyFiltered: 'No reports match this filter',
        loadFailed: 'Could not load your reports. Please try again.',
        retry: 'Retry',
        pagination: 'Reports pagination',
        pageInfo: 'Page {page} / {total} · {count} total',
        prev: 'Previous',
        next: 'Next'
      },
      sanctions: {
        types: {
          MUTE: 'Mute',
          OTHER: 'Account sanction'
        },
        state: {
          active: 'Active',
          revoked: 'Revoked',
          expired: 'Expired'
        },
        reasonLabel: 'Reason',
        startsAt: 'Started: {time}',
        expiresAt: 'Expires: {time}',
        permanent: 'Duration: Permanent',
        revokedAt: 'Revoked: {time}',
        empty: 'No sanctions on your account',
        loadFailed: 'Could not load your sanctions. Please try again.',
        retry: 'Retry'
      },
      appeal: {
        action: 'Submit appeal',
        pendingAction: 'Appeal pending',
        status: {
          PENDING: 'Appeal pending',
          APPROVED: 'Appeal approved',
          REJECTED: 'Appeal rejected'
        },
        latestTitle: 'Latest appeal',
        reasonLabel: 'Appeal reason',
        submittedAt: 'Submitted {time}',
        reviewedAt: 'Reviewed {time}',
        reviewNoteLabel: 'Review note',
        dialogTitle: 'Appeal sanction',
        dialogLead: 'Explain why this sanction should be reconsidered. You will receive a notification once reviewed.',
        placeholder: 'Describe your appeal reason (max 500 characters)',
        charCount: '{count} / 500',
        cancel: 'Cancel',
        submit: 'Submit appeal',
        submitting: 'Submitting…',
        submitted: 'Appeal submitted for review'
      }
    },
    merchant: {
      title: 'Become a merchant',
      description: 'Submit your shop details. Once a reviewer approves them you can start selling.',
      shopName: 'Shop name',
      intendedProducts: 'What you plan to sell',
      formHint: 'Describing your categories precisely helps us review faster. The decision appears on this page.',
      submit: 'Submit application',
      submitting: 'Submitting…',
      withdraw: 'Withdraw application',
      withdrawing: 'Withdrawing…',
      reviewNote: 'Reviewer note: {note}',
      enterWorkspace: 'Open Merchant Center',
      workspaceHint: 'Listing products, handling orders and shipping all happen in the Merchant Center.',
      credential: {
        subtitle: 'Your account is an approved platform merchant. Below is your registered shop credential.',
        badge: 'Merchant Credential',
        serialNoLabel: 'Shop ID',
        serialNo: 'Shop ID #{id}',
        avatarLabel: 'Shop mark',
        emptySummary: 'No shop summary provided yet',
        menuHint: 'To list products, fulfill orders, or request payouts, open the user menu in the bottom-left sidebar and select "Merchant center".',
        shopStatus: {
          ACTIVE: 'Active',
          SUSPENDED: 'Suspended',
          CLOSED: 'Closed'
        },
        privilege: {
          full: 'Full listing & order fulfillment',
          fulfilOnly: 'Order & after-sale fulfillment only',
          closed: 'Closed (read-only archive)'
        },
        fields: {
          shopName: 'Shop name',
          owner: 'Registered owner',
          tier: 'Shop tier',
          privilege: 'Operating scope',
          approvedAt: 'Approved date',
          summary: 'Shop summary',
          scope: 'Registered categories'
        }
      },
      status: {
        pending: 'Under review',
        pendingHint: 'We will get to it shortly. You can withdraw while it is pending.',
        approved: 'Approved',
        approvedHint: 'Your shop is open. Head to the merchant console to list products.',
        rejected: 'Not approved',
        rejectedHint: 'Address the reviewer note and submit again.',
        withdrawn: 'Withdrawn',
        withdrawnHint: 'You withdrew this application. You can submit a new one anytime.'
      }
    },
    history: {
      pagination: 'History pages',
      page: 'Page {page}',
      title: 'Viewing history',
      description: 'Works you view for more than 5 seconds on their page appear here. Only you can see them, and they are kept for 180 days.',
      clear: 'Clear history',
      clearTitle: 'Clear viewing history',
      clearHint: 'This cannot be undone, and future recommendations will no longer draw on these records.',
      cleared: 'Cleared {count} records',
      remove: 'Remove from history',
      empty: 'Nothing here yet. Go find something you like.',
      emptyFiltered: 'No matching viewing history',
      resetFilters: 'Reset filters',
      filterLabel: 'Filter by content type',
      searchLabel: 'Search viewing history',
      searchPlaceholder: 'Search viewed titles',
      types: {
        ALL: 'All',
        VIDEO: 'Video',
        MUSIC: 'Music',
        LITERATURE: 'Literature',
        GALLERY: 'Gallery',
        GAME: 'Game'
      },
      loadFailed: 'Could not load your viewing history',
      retry: 'Retry'
    },
    addresses: {
      title: 'Shipping addresses',
      description: 'Save the addresses you use often and pick one at checkout. Editing here never changes an order you already placed.',
      create: 'Add address',
      createTitle: 'Add shipping address',
      editTitle: 'Edit shipping address',
      edit: 'Edit',
      delete: 'Delete',
      deleteTitle: 'Delete shipping address',
      deleteHint: 'Orders you already placed keep the address they were shipped to, so deleting this one is safe.',
      empty: 'No addresses yet. Add one to place orders.',
      default: 'Default',
      setDefault: 'Set as default',
      setAsDefault: 'Make this my default address',
      receiverName: 'Recipient',
      receiverPhone: 'Phone',
      province: 'Province',
      city: 'City',
      district: 'District (optional)',
      detail: 'Street address',
      postalCode: 'Postal code',
      loadFailed: 'Could not load your shipping addresses. Please try again.'
    },
    hero: {
      uidLabel: 'UID: {uid}',
      unknownLocation: 'Unknown',
      emptyBio: 'This user is too lazy to write a bio',
      viewProfile: 'View profile',
      changeBanner: 'Change banner'
    },
    stats: {
      // The five cells of AccountStatsCard. Works are not split per section —
      // separate video/gallery/music cells are mostly zeroes for most people.
      articles: 'Works',
      posts: 'Updates',
      // Works + forum topics + products
      favorites: 'Favorites',
      likes: 'Likes',
      followers: 'Followers'
    },
    profile: {
      unsetNickname: 'Unnamed',
      saveSuccess: 'Saved',
      editable: {
        title: 'Basic info',
        subtitle: 'Nickname, signature, birthday and other basic information'
      },
      fields: {
        username: 'Username',
        usernameHint: 'Use {min}–30 letters, numbers, underscores or hyphens',
        usernameLocked: 'Username changes are currently disabled by the administrator',
        nickname: 'Nickname',
        bio: 'Signature',
        bioPlaceholder: 'Tell others about yourself',
        bioHint: 'Up to 200 characters',
        qq: 'QQ',
        qqPlaceholder: 'Optional',
        birthday: 'Birthday',
        birthdayPlaceholder: 'Select date',
        privacy: 'Privacy',
        gender: 'Gender',
        race: 'Race',
        racePlaceholder: 'e.g. Creator / Persona',
        location: 'Location',
        locationPlaceholder: 'e.g. San Francisco'
      },
      privacy: {
        public: 'Visible to everyone',
        friends: 'Visible to mutual followers only',
        private: 'Visible to me only'
      },
      gender: {
        male: 'Male',
        female: 'Female',
        secret: 'Secret'
      },
      errors: {
        nicknameRequired: 'Nickname is required',
        nicknameTooLong: 'Nickname is too long (max 32)',
        bioTooLong: 'Signature is too long (max 200)',
        saveFailed: 'Save failed, please try again',
        uploadFailed: 'Upload failed, please try again'
      }
    },
    security: {
      showPassword: 'Show password',
      hidePassword: 'Hide password',
      hero: {
        heading: 'Security score',
        title: 'Improve your account security',
        action: 'Recommended next step:',
        prompt: 'Improve your account security. Recommended next step: ',
        checklistLabel: 'Security checklist',
        bindPhone: 'Bind phone',
        bindEmail: 'Bind email',
        setPassword: 'Set a password',
        bindQq: 'Bind QQ',
        allDone: 'All security checks are complete. Your account is well protected.',
        riskLow: 'Low risk',
        riskMedium: 'Medium risk',
        riskHigh: 'High risk'
      },
      settings: {
        title: 'Account settings',
        password: {
          label: 'Password',
          desc: 'A strong password keeps your account safer',
          action: 'Change password'
        },
        email: {
          label: 'Email',
          empty: 'No email bound',
          action: 'Change email',
          bind: 'Bind email',
          unavailable: 'This site has not set up mail yet, so the email cannot be changed right now'
        },
        phone: {
          label: 'Phone',
          empty: 'No phone bound',
          action: 'Bind phone',
          changeAction: 'Change phone'
        }
      },
      social: {
        title: 'Social accounts',
        qq: {
          label: 'QQ',
          unbound: 'Not bound',
          bind: 'Bind',
          unbind: 'Unbind'
        },
        wx: {
          label: 'WeChat',
          unbound: 'Not bound',
          bind: 'Bind',
          unbind: 'Unbind'
        }
      },
      password: {
        title: 'Change password',
        subtitle: 'Update your password regularly to keep your account safe',
        old: 'Current password',
        new: 'New password (8–64 characters, letters and digits)',
        confirm: 'Confirm new password',
        submit: 'Update password',
        cancel: 'Cancel'
      },
      passwordSuccess: 'Password updated',
      emailDialog: {
        title: 'Change email',
        bindTitle: 'Bind email',
        hint: 'The code goes to the new address. Your email can be used to recover the password, so changing it needs your current password.',
        newEmail: 'New email',
        currentPassword: 'Current password',
        passwordRequired: 'Enter your current password',
        cancel: 'Cancel',
        confirm: 'Change email',
        saving: 'Submitting...',
        changed: 'Email changed'
      },
      comingSoon: 'Coming soon',
      comingSoonHint: 'This feature is under development.',
      sessions: {
        title: 'Active sessions',
        subtitle: 'Review active sign-in sessions for your account and sign out unrecognized or unused devices.',
        refresh: 'Refresh',
        currentBadge: 'Current',
        channelWeb: 'Web browser',
        channelNative: 'Mobile app',
        issuedAt: 'Signed in',
        expiresAt: 'Expires',
        signOut: 'Sign out',
        signingOut: 'Signing out...',
        signOutOthers: 'Sign out all other devices',
        signingOutOthers: 'Signing out...',
        confirmOthersTitle: 'Sign out all other devices?',
        confirmOthersMessage: 'This will immediately sign out all other web and mobile sessions ({count} total) while keeping your current session and personal access tokens active.',
        confirmOthersAction: 'Sign out others',
        empty: 'No active sessions found',
        revokeSuccess: 'Session signed out',
        revokeOthersSuccess: 'Signed out of all other devices',
        loadFailed: 'Failed to load active sessions. Please try again.',
        revokeFailed: 'Failed to sign out this session. Please try again.',
        revokeOthersFailed: 'Failed to sign out other devices. Please try again.'
      },
      errors: {
        mismatch: 'Passwords do not match',
        changeFailed: 'Failed to change password. Please check your current password.'
      }
    },
    growth: {
      level: {
        title: 'Current level',
        toNext: '{exp} EXP to next level',
        loadFailed: 'Failed to load level rules, please refresh',
        empty: 'No level rules configured',
        preview: 'Level preview',
        maxed: 'Max level'
      },
      tabs: {
        tasks: 'Tasks',
        logs: 'EXP log'
      },
      tasks: {
        title: 'Tasks',
        subtitle: 'Earn EXP and points by completing tasks',
        daily: 'Daily',
        dailyHint: 'Repeatable each day',
        recommended: 'Recommended',
        once: 'One-time',
        done: 'Done',
        loadFailed: 'Could not load growth tasks. Please retry.',
        empty: 'No tasks yet'
      },
      expLog: {
        title: 'Recent EXP changes',
        retentionHint: 'Last {days} days only',
        loadFailed: 'Could not load EXP records. Please retry.',
        empty: 'No EXP records in the last 30 days'
      },
      rules: {
        title: 'Level rules'
      }
    },
    wallet: {
      rechargeHistory: {
        title: 'Recharges', empty: 'No recharges yet', failed: 'Could not load recharges',
        status: { CREATED: 'Unpaid', PAID: 'Paid', REFUNDED: 'Refunded', CLOSED: 'Closed', FAILED: 'Failed' }
      },
      summary: {
        balance: 'Balance',
        points: 'Points'
      },
      actions: {
        recharge: 'Top up',
        earnPoints: 'Earn points'
      },
      pointsHint: 'Earn points by doing tasks',
      recharge: {
        record: 'Balance top-up',
        title: 'Top up balance',
        presets: 'Quick amounts',
        amount: 'Amount (CNY)',
        amountHint: '0.01–50,000 CNY, up to two decimal places',
        notice: 'Top-up notice',
        payAmount: 'Pay ¥{amount}',
        confirm: 'Go to payment',
        success: 'Top-up successful. Your balance has been updated',
        received: 'Top-up successful',
        receivedAmount: '¥{amount} added to your balance',
        receiptHint: 'Your funds are available for purchases in the store.',
        receivedAt: 'Credited at',
        viewHistory: 'View balance history',
        refreshBalance: 'Refresh balance and history',
        updatingBalance: 'Updating balance and history…',
        balanceRefreshFailed: 'Your top-up succeeded, but the balance or history could not refresh. Refresh to view it; do not pay again.',
        pending: 'Top-up is not confirmed yet. Refresh the status if you have paid; do not pay again.',
        syncFailed: 'Unable to confirm your top-up. Refresh to try again; do not pay again.',
        refresh: 'Refresh top-up status',
        refreshing: 'Confirming…',
        failed: 'Top-up not completed'
      },
      tabs: {
        balance: 'Balance log',
        points: 'Points log'
      },
      filter: {
        all: 'All',
        balance: 'Balance',
        points: 'Points'
      },
      history: {
        title: 'Transactions',
        loadFailed: 'Transactions could not be loaded. Please try again.',
        empty: 'No records yet'
      }
    }
  },
  userHome: {
    loadFailed: 'Failed to load user info, please try again later',
    unsetBio: 'This user has not added a bio yet',
    // 没有公开主页的两种账号：简介处显示这句说明
    restricted: {
      banned: 'This user has been banned. Their profile and posts are hidden.',
      system: 'System account that keeps comments left by guests on the old site. It has no profile.'
    },
    joinedAt: 'Joined {date}',
    uid: 'UID',
    unknownLocation: 'Unknown',
    actions: {
      follow: 'Follow',
      following: 'Following',
      message: 'Message',
      editAccount: 'Account center',
      block: 'Block',
      unblock: 'Unblock',
      visitShop: 'Visit Shop',
      storefrontTitle: '{action} · {shop}',
      storefrontTitleWithCount: '{action} · {shop} ({count} items)',
      storefrontProductCount: '{count} items'
    },
    block: {
      confirmTitle: 'Block user',
      confirmMessage: 'Blocking "{name}" prevents follows, comments, mentions, and direct messages between you, and removes any existing follow relationships in both directions.',
      confirmAction: 'Block',
      blockedSuccess: 'User blocked',
      unblockedSuccess: 'User unblocked',
      blockFailed: 'Could not block this user. Please try again.',
      unblockFailed: 'Could not unblock this user. Please try again.',
      followBlocked: 'Unable to follow this user due to a block'
    },
    stats: {
      followers: 'Followers',
      following: 'Following',
      likes: 'Likes'
    },
    tabs: {
      label: 'Profile sections',
      works: 'Works',
      posts: 'Updates',
      favorites: 'Favorites',
      comments: 'Comments',
      followers: 'Followers'
    },
    favoriteKinds: {
      articles: 'Works',
      topics: 'Topics',
      products: 'Products'
    },
    worksFilter: {
      typeLabel: 'Filter works by media type',
      sortLabel: 'Sort works',
      searchLabel: 'Search this creator’s works',
      searchPlaceholder: 'Search titles or tags',
      emptyFiltered: 'No works in this category yet',
      emptySearch: 'No matching works found',
      reset: 'View all works',
      sorts: {
        LATEST: 'Latest',
        VIEWS: 'Most Viewed',
        LIKES: 'Most Liked'
      },
      types: {
        ALL: 'All',
        VIDEO: 'Video',
        MUSIC: 'Music',
        GALLERY: 'Gallery',
        GAME: 'Game',
        LITERATURE: 'Literature'
      }
    },
    commentOn: 'Commented on',
    viewOriginalWork: 'View original work',
    commentedAction: 'Left a comment',
    repliedAction: 'Replied to',
    empty: { works: 'No published works yet', posts: 'No posts yet', favorites: 'No favorites yet', publicFavorites: 'This user has no public work favorites', comments: 'No comments yet', followers: 'No followers yet', following: 'Not following anyone yet' },
    privateList: { followers: 'This user’s followers list is private', following: 'This user’s following list is private' },
    birthdayMonthDay: 'Birthday {month}/{day}',
    loadMore: 'Load more'
  }
}
