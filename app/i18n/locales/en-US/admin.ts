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
      title: 'System config',
      subtitle: 'Maintain global key/value config (JSON value)',
      keyLabel: 'Key',
      keyPlaceholder: 'e.g. site_basic',
      nameLabel: 'Name',
      descriptionLabel: 'Description',
      valueLabel: 'Value (JSON)',
      valuePlaceholder: '{ "siteName": "EUFrame" }',
      load: 'Load',
      notFound: 'No config for this key. Fill in values and save to create.',
      jsonInvalid: 'Value is not valid JSON'
    }
  }
}
