/**
 * Admin console copy. Mirror of zh-CN/admin.ts; see that file for namespace conventions.
 */
export default {
  admin: {
    brand: 'Admin Center',
    nav: {
      groups: {
        overview: 'Overview',
        operations: 'Operations',
        rulesIncentives: 'Rules & Incentives',
        siteConfiguration: 'Site Configuration',
        platform: 'Platform'
      },
      items: {
        dashboard: 'Dashboard',
        users: 'Users',
        content: 'Content review',
        taxonomy: 'Content taxonomy',
        forum: 'Forum',
        reports: 'Reports',
        growth: 'Growth'
      },
      pendingCount: '{count} pending'
    },
    forum: {
      title: 'Forum management',
      description: 'Topic review, moderation and board operations',
      tabs: { topics: 'Topics', boards: 'Boards', categories: 'Categories', applications: 'Applications' },
      topics: {
        filterLabel: 'Filter topics by status',
        filters: {
          all: 'All',
          PENDING: 'Pending',
          PUBLISHED: 'Published',
          REJECTED: 'Rejected',
          HIDDEN: 'Hidden',
          DELETED: 'Recycle bin'
        },
        keywordPlaceholder: 'Search by title…',
        totalCount: '{count} topics',
        columns: {
          id: 'ID',
          title: 'Title',
          board: 'Board',
          author: 'Author',
          status: 'Status',
          stats: 'Stats',
          createdAt: 'Created',
          actions: 'Actions'
        },
        status: {
          PUBLISHED: 'Published',
          PENDING: 'Pending',
          REJECTED: 'Rejected',
          HIDDEN: 'Hidden',
          DELETED: 'Deleted'
        },
        statsCell: '{replies} replies · {views} views',
        actions: {
          approve: 'Approve',
          reject: 'Reject',
          view: 'View',
          pin: 'Pin',
          feature: 'Feature',
          lock: 'Lock',
          unlock: 'Unlock',
          hide: 'Hide',
          restore: 'Restore',
          delete: 'Delete'
        },
        pinScopes: { NONE: 'Not pinned', BOARD: 'Board pin', GLOBAL: 'Global pin' },
        rejectTitle: 'Reject topic',
        rejectPlaceholder: 'Rejection reason (sent to the author)',
        reasonPlaceholder: 'Moderation note (optional, audited)',
        approveSuccess: 'Approved and published',
        rejectSuccess: 'Rejected',
        pinned: { NONE: 'Unpinned', BOARD: 'Pinned in board', GLOBAL: 'Pinned site-wide' },
        featuredOn: 'Marked as featured',
        featuredOff: 'Featured mark removed',
        lockedOn: 'Locked — replies are closed',
        lockedOff: 'Unlocked — replies are open',
        hideSuccess: 'Hidden',
        restoreSuccess: 'Restored',
        deleteSuccess: 'Moved to recycle bin',
        empty: 'No topics match the filters'
      },
      boards: {
        create: 'New board',
        columns: {
          id: 'ID',
          board: 'Board',
          slug: 'Slug',
          category: 'Category',
          access: 'Access',
          sort: 'Sort',
          status: 'Status',
          stats: 'Stats',
          actions: 'Actions'
        },
        status: { ACTIVE: 'Active', HIDDEN: 'Hidden' },
        uncategorized: 'Uncategorised',
        viewAccess: { PUBLIC: 'Public', SIGNIN: 'Members only', VIP: 'VIP only' },
        postAccess: { ALL: 'Anyone can post', SIGNIN: 'Members can post', VIP: 'VIP can post', MODERATOR: 'Moderators only' },
        statsCell: '{topics} topics · {replies} replies · {follows} follows',
        edit: 'Edit',
        form: {
          createTitle: 'New board',
          editTitle: 'Edit board',
          slug: 'Slug (immutable after creation)',
          slugPlaceholder: 'e.g. general-chat, lowercase/digits/hyphens',
          name: 'Name',
          description: 'Description',
          icon: 'Icon (i-lucide-*)',
          sort: 'Sort value (smaller first)',
          status: 'Status',
          category: 'Category',
          viewAccess: 'Read access',
          postAccess: 'Post access',
          save: 'Save',
          cancel: 'Cancel'
        },
        createSuccess: 'Board created',
        updateSuccess: 'Board updated',
        empty: 'No boards yet'
      },
      categories: {
        create: 'New category',
        columns: { id: 'ID', name: 'Name', slug: 'Slug', sort: 'Sort', boards: 'Boards', actions: 'Actions' },
        edit: 'Edit',
        delete: 'Delete',
        deleteTitle: 'Delete category',
        deleteHint: 'Delete category "{name}"? Its {count} board(s) become uncategorised — the boards themselves are kept.',
        form: {
          createTitle: 'New category',
          editTitle: 'Edit category',
          slug: 'Slug (immutable after creation)',
          slugPlaceholder: 'e.g. pony-talk, lowercase/digits/hyphens',
          name: 'Name',
          sort: 'Sort value (smaller first)'
        },
        createSuccess: 'Category created',
        updateSuccess: 'Category updated',
        deleteSuccess: 'Category deleted',
        empty: 'No categories yet'
      },
      applications: {
        statusFilterLabel: 'Application status filter',
        filters: { PENDING: 'Pending', APPROVED: 'Approved', REJECTED: 'Rejected', ALL: 'All' },
        count: '{count} total',
        columns: {
          applicant: 'Applicant',
          board: 'Board',
          reason: 'Reason',
          status: 'Status',
          createdAt: 'Submitted',
          actions: 'Actions'
        },
        status: { PENDING: 'Pending', APPROVED: 'Approved', REJECTED: 'Rejected' },
        approve: 'Approve',
        reject: 'Reject',
        approveTitle: 'Approve moderator application',
        rejectTitle: 'Reject moderator application',
        decisionHint: '{user} applied to moderate "{board}".',
        note: 'Handling note (optional, recorded in the audit log)',
        empty: 'No matching applications'
      },
      moderators: {
        action: 'Moderators',
        title: '{board} · Moderators',
        current: 'Current moderators',
        empty: 'No moderators for this board yet',
        grant: 'Appoint',
        revoke: 'Remove',
        searchLabel: 'Search users',
        searchHint: 'Type a nickname or username, then appoint from the results'
      }
    },
    reports: {
      title: 'Reports',
      description: 'Reports on works, topics, replies, comments and users are handled here',
      statusFilterLabel: 'Filter reports by status',
      typeFilterLabel: 'Filter reports by target type',
      statusFilters: { OPEN: 'Open', RESOLVED: 'Resolved', DISMISSED: 'Dismissed' },
      allTypes: 'All types',
      columns: {
        id: 'ID',
        target: 'Reported content',
        reporter: 'Reporter',
        reason: 'Reason',
        status: 'Status',
        handled: 'Handled',
        createdAt: 'Reported at',
        actions: 'Actions'
      },
      reasons: {
        SPAM: 'Spam or ads',
        ABUSE: 'Harassment',
        ILLEGAL: 'Illegal content',
        PORN: 'Sexual content',
        OTHER: 'Other'
      },
      status: { OPEN: 'Open', RESOLVED: 'Resolved', DISMISSED: 'Dismissed' },
      targetType: { ARTICLE: 'Work', TOPIC: 'Topic', REPLY: 'Reply', COMMENT: 'Comment', USER: 'User' },
      targetMissing: 'Content was deleted',
      view: 'View',
      resolve: 'Resolve',
      dismiss: 'Dismiss',
      handleTitle: 'Handle report',
      notePlaceholder: 'Handling note (optional, kept on the report)',
      handledBy: '{name} · {time}',
      resolveSuccess: 'Report resolved',
      muteAuthor: 'Also mute {name}',
      muteDefaultReason: 'Resolved from a report',
      muteSuccess: 'User muted',
      alreadyMuted: 'This user is already muted',
      muteDurationLabel: 'Mute duration',
      mute1d: '1 day',
      mute3d: '3 days',
      mute7d: '7 days',
      mute30d: '30 days',
      muteForever: 'Permanent',
      dismissSuccess: 'Report dismissed',
      empty: 'No reports'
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
      clearSearch: 'Clear search',
      noPermission: 'Current account is not an admin',
      saveSuccess: 'Saved',
      deleteSuccess: 'Deleted',
      operationSuccess: 'Done',
      operationFailed: 'Operation failed'
    },
    dashboard: {
      title: 'Dashboard',
      subtitle: 'Community operations, content governance and platform overview',
      updatedAt: 'Updated {time}',
      stats: {
        totalUsers: 'Registered users',
        totalUsersHint: 'All-time accounts',
        totalContents: 'Total resources',
        totalContentsHint: 'Across all content states',
        pendingReviews: 'Pending reviews',
        pendingHint: '{rate}% of all content',
        published: 'Published content',
        publishedHint: '{rate}% publish rate'
      },
      status: { published: 'Published', pending: 'Pending', rejected: 'Rejected', draft: 'Drafts', archived: 'Archived' },
      queue: {
        title: 'Review queue',
        subtitle: 'Prioritize the latest submissions',
        openWorkbench: 'Open review workbench',
        author: 'Author #{id}',
        emptyTitle: 'Review queue is clear',
        emptyHint: 'There are no submissions waiting for review'
      },
      health: {
        title: 'Content governance',
        subtitle: 'Live snapshot from actual content states',
        attention: 'Needs attention',
        normal: 'Operating normally',
        publishedRate: 'Publish rate',
        pendingRate: 'Pending rate',
        rejectedRate: 'Reject rate',
        inconsistent: 'Content state totals are temporarily inconsistent. Refresh or inspect historical data.'
      },
      users: { title: 'Recent registrations', subtitle: 'Latest accounts by creation time', manage: 'Manage all users' },
      quick: {
        title: 'Quick management',
        subtitle: 'Jump to common operations and platform settings',
        review: 'Content review',
        reviewHint: 'Process submissions, media and review history',
        users: 'User management',
        usersHint: 'Find accounts and adjust roles or status',
        growth: 'Growth system',
        growthHint: 'Configure levels, tasks and check-in rules',
        storage: 'Object storage',
        storageHint: 'Manage locations, credentials and connection tests'
      },
      contentTypes: { video: 'Video', music: 'Music', literature: 'Literature', gallery: 'Gallery', game: 'Game' }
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
      filterLabel: 'Filter submissions by status',
      keywordPlaceholder: 'Search by title…',
      totalCount: '{count} items',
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
    taxonomy: {
      title: 'Content taxonomy',
      description: 'Maintain subcategory catalogs for videos, music, literature, galleries and games',
      typeFilter: 'Content domain',
      allTypes: 'All domains',
      catalogHint: 'The catalog is managed here. Deactivating a term preserves existing article assignments.',
      selectTypeFirst: 'Select a content domain first',
      loadFailed: 'Could not load the taxonomy catalog',
      saveFailed: 'Could not save the taxonomy catalog',
      newDimension: 'New taxonomy dimension',
      newDimensionHint: 'A dimension represents one independent classification angle, such as genre, format or length.',
      editDimension: 'Edit dimension',
      editTerm: 'Edit term',
      key: 'Key',
      nameZh: 'Chinese name',
      nameEn: 'English name',
      descriptionField: 'Description',
      selectionMode: 'Selection mode',
      single: 'Single',
      multi: 'Multiple',
      position: 'Order',
      active: 'Active',
      inactive: 'Inactive',
      terms: 'Terms',
      addTerm: 'New term',
      noTerms: 'This dimension has no terms yet',
      parent: 'Parent term',
      root: 'Top level',
      childTerm: 'Child term',
      empty: 'No taxonomy dimensions',
      columns: { name: 'Name', key: 'Key', parent: 'Parent', position: 'Order', status: 'Status', actions: 'Actions' },
      dimensionCreated: 'Dimension created',
      dimensionSaved: 'Dimension saved',
      termCreated: 'Term created',
      termSaved: 'Term saved',
      types: { VIDEO: 'Video', MUSIC: 'Music', LITERATURE: 'Literature', GALLERY: 'Gallery', GAME: 'Game' }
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
      entries: {
        'user-policy': { title: 'User policy', desc: 'Registration, verification and default account rules' },
        'content-policy': { title: 'Content policy', desc: 'Publishing review, comments, danmaku and upload limits' },
        'download-policy': { title: 'Download policy', desc: 'Login requirement and tiered rate limits (standard / pass)' },
        'community-policy': { title: 'Community policy', desc: 'Posting, review and browsing permissions' },
        'mall-policy': { title: 'Mall policy', desc: 'Currency, points exchange and transaction rules' },
        'site-basics': { title: 'Site basics', desc: 'Site identity, branding, filings and copyright' },
        'feature-modules': { title: 'Feature modules', desc: 'Control public content module entry points' },
        storage: { title: 'Storage', desc: 'Uploads, CDN and object storage configuration' },
        mail: { title: 'Mail', desc: 'SMTP service for verification and notifications' },
        'third-party-login': { title: 'Third-party login', desc: 'Configure QQ OAuth login and account binding' },
        announcement: { title: 'Announcement', desc: 'Configure the site-wide user announcement' },
        maintenance: { title: 'Maintenance', desc: 'Configure maintenance mode and notice' }
      },
      sensitivePlaceholder: 'Hidden for security; leave blank to keep unchanged',
      status: { active: 'Active', presentation: 'Display only', planned: 'Planned', restartRequired: 'Restart required' },
      statusHelp: { active: 'Changes take effect at runtime.', presentation: 'Displayed for reference and cannot be saved.', planned: 'This setting is planned and is read-only.', restartRequired: 'Save is supported, but a service restart is required.' },
      sections: {
        site_basic: { title: 'Site basics', desc: 'Site name, logo, ICP filing and copyright' },
        feature_modules: { title: 'Feature modules', desc: 'Toggle content modules; disabled ones are hidden from the public nav' },
        user_policy: { title: 'Users & signup', desc: 'Registration switch, verification and default account policy' },
        content_policy: { title: 'Content & review', desc: 'Publish review, comments, danmaku and upload limits' },
        download_policy: { title: 'Download policy', desc: 'Login requirement and rate limits for standard and pass users' },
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
        download_policy: {
          requireLogin: 'Require login to download',
          userPerMinute: 'Standard · per minute',
          userPerHour: 'Standard · per hour',
          passPerMinute: 'Pass · per minute',
          passPerHour: 'Pass · per hour',
          ipPerHour: 'Per IP · per hour'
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
          mediaUploadProvider: 'Contribution media storage',
          mediaDeliveryMode: 'Contribution media delivery',
          s3Endpoint: 'S3-compatible endpoint',
          s3Region: 'S3 region',
          s3Bucket: 'S3 bucket',
          workerGatewayBaseUrl: 'Worker gateway URL',
          storageType: 'Avatar and banner storage',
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
        oauth_config: { qqEnabled: 'Enable QQ login', qqAppId: 'QQ App ID', qqAppKey: 'QQ App Key', qqRedirectUri: 'QQ callback URL' },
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
        download_policy: {
          requireLogin: 'When off, guests can download too (not recommended); rate limits are the core guard against hotlinking and scraping',
          ipPerHour: 'Cross-account: max downloads per hour from one IP, to stop multi-account scraping'
        },
        community_policy: { dailyPostLimit: '0 means unlimited' },
        mall_policy: { pointsPerCurrency: 'How many points equal 1 unit of currency' },
        storage_config: {
          mediaUploadProvider: 'Changes apply to new upload sessions only. Existing sessions retain their provider. Credentials are configured through server environment variables.',
          mediaDeliveryMode: 'S3 presigning and the Worker gateway both issue short-lived grants. Deploy the branded Worker gateway before enabling that mode.',
          s3Endpoint: 'Supports Cloudflare R2, MinIO, and S3-compatible OSS/COS endpoints.',
          workerGatewayBaseUrl: 'For example https://bucket.eqmemory.cn, without an object path.'
        },
        announcement: { maintenanceMode: 'When on, only admins can access (needs backend enforcement)' }
      },
      opt: {
        role: { USER: 'User', EDITOR: 'Reviewer', MERCHANT: 'Merchant', VIP: 'VIP', ADMIN: 'Administrator' },
        storage: { local: 'Local', '123pan': '123 Pan', oss: 'Aliyun OSS', s3: 'S3-compatible storage' },
        delivery: { local: 'Backend-controlled stream', s3Presign: 'S3 presigned URL', workerGateway: 'Cloudflare Worker gateway' },
        level: { info: 'Info', warning: 'Warning', critical: 'Critical' }
      }
    }
  }
}
