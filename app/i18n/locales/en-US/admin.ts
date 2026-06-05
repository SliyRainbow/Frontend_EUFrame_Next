/**
 * Admin console copy. Mirror of zh-CN/admin.ts; see that file for namespace conventions.
 */
export default {
  admin: {
    brand: 'EUFrame · Admin',
    nav: {
      groups: {
        overview: 'Overview',
        moderation: 'Moderation',
        system: 'System'
      },
      items: {
        dashboard: 'Dashboard',
        users: 'Users',
        content: 'Content review',
        growth: 'Growth',
        system: 'System config'
      }
    },
    common: {
      refresh: 'Refresh',
      reload: 'Reload',
      save: 'Save',
      cancel: 'Cancel',
      confirm: 'Confirm',
      delete: 'Delete',
      edit: 'Edit',
      add: 'Add',
      empty: 'No data',
      loading: 'Loading...',
      pageInfo: 'Page {page}/{total} · {count} items',
      prev: 'Prev',
      next: 'Next',
      keywordPlaceholder: 'Search keyword',
      noPermission: 'Current account is not an admin',
      saveSuccess: 'Saved',
      deleteSuccess: 'Deleted',
      operationSuccess: 'Done',
      operationFailed: 'Operation failed'
    },
    dashboard: {
      title: 'Dashboard',
      subtitle: 'Key community metrics at a glance',
      stats: {
        totalUsers: 'Registered users',
        totalContents: 'Total resources',
        pendingReviews: 'Pending reviews'
      }
    },
    users: {
      title: 'Users',
      subtitle: 'Search, adjust roles / status, modify balance and points',
      columns: {
        id: 'ID',
        nickname: 'Nickname',
        username: 'Username',
        email: 'Email',
        role: 'Role',
        status: 'Status',
        balance: 'Balance',
        points: 'Points',
        createdAt: 'Created',
        actions: 'Actions'
      },
      status: {
        active: 'Active',
        banned: 'Banned'
      },
      detail: {
        title: 'User detail',
        backToList: 'Back to list',
        sectionProfile: 'Account info',
        sectionWallet: 'Wallet adjust',
        sectionGrowth: 'Growth adjust'
      },
      form: {
        username: 'Username',
        password: 'Reset password (leave blank to keep)',
        role: 'Role',
        status: 'Status',
        balanceLabel: 'Balance (overwrite)',
        pointsLabel: 'Points (overwrite)',
        reason: 'Reason',
        reasonPlaceholder: 'Will be persisted to the audit log',
        adjustAmount: 'Adjust amount (+/-)',
        adjustType: 'Adjust type',
        adjustTypePoints: 'Points',
        adjustTypeExperience: 'Experience'
      }
    },
    content: {
      title: 'Content review',
      subtitle: 'Inspect and process uploaded resources',
      filters: {
        all: 'All',
        pending: 'Pending',
        published: 'Published',
        rejected: 'Rejected'
      },
      columns: {
        id: 'ID',
        title: 'Title',
        type: 'Type',
        author: 'Author',
        status: 'Status',
        createdAt: 'Created',
        actions: 'Actions'
      },
      review: {
        approve: 'Approve',
        reject: 'Reject',
        reasonPlaceholder: 'Reject reason (max 500 chars)',
        confirmTitle: 'Confirm review',
        confirmApprove: 'Approve this resource?',
        confirmReject: 'Reject this resource? The author will be notified.'
      }
    },
    growth: {
      title: 'Growth system',
      subtitle: 'Maintain levels, task rules and sign-in cycle',
      tabs: {
        levels: 'Levels',
        tasks: 'Tasks',
        signin: 'Sign-in'
      },
      levels: {
        level: 'Level',
        minExp: 'Min EXP',
        name: 'Title',
        icon: 'Icon URL',
        privileges: 'Privileges (JSON)'
      },
      tasks: {
        taskCode: 'Task code',
        name: 'Name',
        description: 'Description',
        expReward: 'EXP reward',
        pointsReward: 'Points reward',
        dailyLimit: 'Daily cap (0=unlimited)',
        type: 'Type',
        typeDaily: 'Daily',
        typeOnce: 'One-time',
        isActive: 'Active'
      },
      signin: {
        dayNumber: 'Day #',
        rewardPoints: 'Points',
        rewardExp: 'EXP',
        extraReward: 'Extra reward JSON',
        isCycleEnd: 'Cycle end',
        saveAll: 'Save full cycle',
        replaceHint: 'Backend replaces the entire set on save.'
      }
    },
    system: {
      title: 'System settings',
      subtitle: 'Manage site info, feature modules, user and content policies in one place',
      reset: 'Reset',
      sensitivePlaceholder: 'Hidden for security; leave blank to keep unchanged',
      sections: {
        site_basic: { title: 'Site basics', desc: 'Site name, logo, ICP filing and copyright' },
        feature_modules: { title: 'Feature modules', desc: 'Toggle content modules; disabled ones are hidden from the public nav' },
        user_policy: { title: 'Users & signup', desc: 'Registration switch, verification and default account policy' },
        content_policy: { title: 'Content & review', desc: 'Publish review, comments, danmaku and upload limits' },
        community_policy: { title: 'Community forum', desc: 'Posting, review and browsing permissions' },
        mall_policy: { title: 'Community mall', desc: 'Currency, points exchange and trade policy' },
        storage_config: { title: 'Upload & storage', desc: 'Storage backend, CDN and object-storage credentials' },
        mail_config: { title: 'Mail service', desc: 'SMTP config (for verification codes / notifications)' },
        announcement: { title: 'Announcement & maintenance', desc: 'Site-wide announcement and maintenance mode' }
      },
      fields: {
        site_basic: {
          siteName: 'Site name',
          siteUrl: 'Site URL',
          logoUrl: 'Logo URL',
          faviconUrl: 'Favicon URL',
          slogan: 'Slogan',
          description: 'Description',
          keywords: 'SEO keywords',
          icpBeian: 'ICP filing no.',
          policeBeian: 'Police filing no.',
          copyright: 'Copyright',
          contactEmail: 'Contact email'
        },
        feature_modules: {
          video: 'Video',
          music: 'Music',
          gallery: 'Gallery',
          literature: 'Literature',
          games: 'Games',
          community: 'Community forum',
          market: 'Community mall',
          search: 'Search'
        },
        user_policy: {
          allowRegistration: 'Allow registration',
          requireEmailVerification: 'Require email verification',
          allowGuestBrowse: 'Allow guest browsing',
          allowChangeUsername: 'Allow username change',
          defaultRole: 'Default role',
          usernameMinLength: 'Username min length',
          passwordMinLength: 'Password min length',
          defaultAvatarUrl: 'Default avatar URL'
        },
        content_policy: {
          requireReviewBeforePublish: 'Review before publish',
          allowComments: 'Allow comments',
          commentRequireReview: 'Comments need review',
          allowDanmaku: 'Enable danmaku',
          sensitiveWords: 'Sensitive words',
          maxUploadSizeMb: 'Max upload size (MB)',
          allowedFileTypes: 'Allowed file types'
        },
        community_policy: {
          allowNewThreads: 'Allow new threads',
          threadRequireReview: 'Threads need review',
          allowGuestView: 'Guests can view',
          dailyPostLimit: 'Daily post limit',
          minLevelToPost: 'Min level to post'
        },
        mall_policy: {
          mallEnabled: 'Enable mall',
          currencySymbol: 'Currency symbol',
          pointsPerCurrency: 'Points per unit',
          allowPointsPayment: 'Allow points payment',
          minWithdrawAmount: 'Min withdraw amount',
          shippingFee: 'Default shipping fee'
        },
        storage_config: {
          storageType: 'Storage backend',
          cdnDomain: 'CDN domain',
          maxImageSizeMb: 'Max image size (MB)',
          allowedImageTypes: 'Allowed image types',
          bucket: 'Bucket',
          endpoint: 'Endpoint',
          region: 'Region',
          accessKeyId: 'AccessKey ID',
          accessKeySecret: 'AccessKey Secret'
        },
        mail_config: {
          smtpHost: 'SMTP host',
          smtpPort: 'SMTP port',
          smtpUsername: 'SMTP username',
          smtpPassword: 'SMTP password',
          fromAddress: 'From address',
          fromName: 'From name',
          useSsl: 'Use SSL'
        },
        announcement: {
          maintenanceMode: 'Maintenance mode',
          maintenanceNotice: 'Maintenance notice',
          announcementEnabled: 'Enable announcement',
          announcementText: 'Announcement text',
          announcementLevel: 'Announcement level'
        }
      },
      help: {
        site_basic: { keywords: 'Separate multiple keywords with commas' },
        content_policy: {
          sensitiveWords: 'Matched words are blocked / replaced; comma-separated',
          allowedFileTypes: 'File extensions, comma-separated'
        },
        community_policy: { dailyPostLimit: '0 means unlimited' },
        mall_policy: { pointsPerCurrency: 'How many points equal 1 unit of currency' },
        announcement: { maintenanceMode: 'When on, only admins can access (needs backend enforcement)' }
      },
      opt: {
        role: { USER: 'User', EDITOR: 'Editor' },
        storage: { local: 'Local', '123pan': '123 Pan', oss: 'Aliyun OSS', s3: 'AWS S3' },
        level: { info: 'Info', warning: 'Warning', critical: 'Critical' }
      }
    }
  }
}
