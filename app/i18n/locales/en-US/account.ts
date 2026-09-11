/**
 * Account center + public profile messages.
 * Mirror of [zh-CN/account](../zh-CN/account.ts).
 */
export default {
  account: {
    title: 'Account',
    greeting: 'Manage your profile, security and growth',
    greetingNamed: 'Hi, {name}',
    menu: {
      profile: 'Profile',
      security: 'Security',
      growth: 'My level',
      wallet: 'My assets',
      favorites: 'Saved topics'
    },
    hero: {
      uidLabel: 'UID: {uid}',
      unknownLocation: 'Unknown',
      emptyBio: 'This user is too lazy to write a bio',
      viewProfile: 'View profile',
      changeBanner: 'Change banner'
    },
    stats: {
      video: 'Videos',
      gallery: 'Galleries',
      music: 'Music',
      posts: 'Updates',
      likes: 'Likes',
      followers: 'Followers',
      resources: 'Works',
      products: 'Products',
      comments: 'Comments',
      favorites: 'Favorites'
    },
    profile: {
      unsetNickname: 'Unnamed',
      saveSuccess: 'Saved',
      editable: {
        title: 'Basic info',
        subtitle: 'Nickname, signature, birthday and other public info'
      },
      fields: {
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
        racePlaceholder: 'e.g. Unicorn',
        location: 'Location',
        locationPlaceholder: 'e.g. Ponyville'
      },
      privacy: {
        public: 'Visible to everyone',
        friends: 'Visible to friends only',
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
      hero: {
        title: 'Improve your account security',
        action: 'Please continue to:',
        bindPhone: 'Bind phone',
        bindEmail: 'Bind email',
        setPassword: 'Set a password',
        bindQq: 'Bind QQ',
        allDone: 'Your account is well protected',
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
          action: 'Change email'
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
        new: 'New password (min 6 chars)',
        confirm: 'Confirm new password',
        submit: 'Update password',
        cancel: 'Cancel'
      },
      passwordSuccess: 'Password updated',
      comingSoon: 'Coming soon',
      comingSoonHint: 'This feature is under development.',
      errors: {
        tooShort: 'Password must be at least 6 characters',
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
        empty: 'No tasks yet'
      },
      expLog: {
        title: 'Recent EXP changes',
        empty: 'No EXP records yet'
      },
      rules: {
        title: 'Level rules'
      }
    },
    wallet: {
      summary: {
        balance: 'Balance',
        points: 'Points'
      },
      actions: {
        withdraw: 'Withdraw',
        recharge: 'Top up',
        buyPoints: 'Buy points'
      },
      pointsHint: 'Earn points by doing tasks',
      comingSoon: 'Coming soon',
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
        empty: 'No records yet'
      }
    }
  },
  userHome: {
    loadFailed: 'Failed to load user info, please try again later',
    unsetBio: 'This user has not added a bio yet',
    joinedAt: 'Joined {date}',
    uid: 'UID',
    unknownLocation: 'Unknown',
    actions: {
      follow: 'Follow',
      following: 'Following',
      message: 'Message',
      editAccount: 'Account center'
    },
    stats: {
      followers: 'Followers',
      following: 'Following',
      likes: 'Likes',
      resources: 'Works'
    },
    tabs: {
      works: 'Works',
      posts: 'Updates',
      favorites: 'Favorites',
      comments: 'Comments',
      followers: 'Followers',
      resources: 'Works',
      placeholder: 'Content section coming soon'
    },
    commentOn: 'Commented on',
    loadMore: 'Load more'
  }
}
