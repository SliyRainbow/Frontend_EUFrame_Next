/**
 * Admin console copy. Mirror of zh-CN/admin.ts; see that file for namespace conventions.
 */
export default {
  admin: {
    brand: 'Admin Center',
    reviewBrand: 'Review Center',
    nav: {
      groups: {
        overview: 'Overview',
        content: 'Content',
        community: 'Community',
        operations: 'Operations',
        commerce: 'Shop',
        system: 'System'
      },
      items: {
        dashboard: 'Dashboard',
        users: 'Users',
        content: 'Content review',
        heroPicks: 'Channel picks',
        comments: 'Comments',
        catalog: 'Categories & tags',
        taxonomy: 'Content taxonomy',
        contentTags: 'Tags',
        contentSettings: 'Content settings',
        recommendationMetrics: 'Recommendation metrics',
        forum: 'Forum',
        reports: 'Reports',
        communitySettings: 'Community settings',
        merchantApplications: 'Merchant applications',
        merchants: 'Shops',
        products: 'Products',
        evaluations: 'Reviews',
        productCategories: 'Product categories',
        orders: 'Orders',
        afterSales: 'After-sales disputes',
        refunds: 'Refund checks',
        withdrawals: 'Payouts',
        commerceSettings: 'Shop settings',
        growth: 'Growth',
        decorations: 'Decoration shop',
        contentPassPlans: 'Content pass plans',
        siteSettings: 'Site settings',
        serviceSettings: 'Integrations'
      },
      pendingCount: '{count} pending'
    },
    systemShop: {
      form: {
        name: 'Name',
        description: 'Description (optional)',
        pricePoints: 'Price in points',
        priceAmount: 'Price in balance (¥)',
        priceHint: 'Set at least one price. With both, buyers choose how to pay.',
        permanent: 'Permanent',
        durationDays: 'Duration (days)',
        listed: 'On sale',
        sortOrder: 'Order (lower first)'
      },
      errors: {
        name: 'Enter a name of at most {max} characters',
        pricePoints: 'Points must be a whole number from 1 to {max}',
        priceAmount: 'The balance price must be above 0, with at most two decimals and no more than 100000',
        duration: 'Duration is 1 to {max} days',
        sortOrder: 'Order is a whole number from 0 to 9999'
      }
    },
    contentPassPlans: {
      title: 'Content pass plans',
      description: 'Configure durations, pricing and availability for premium content pass plans',
      create: 'New plan',
      createTitle: 'New plan',
      editTitle: 'Edit plan',
      created: 'Plan created',
      updated: 'Plan saved',
      deleted: 'Deleted “{name}”',
      edit: 'Edit',
      delete: 'Delete',
      deleteTitle: 'Delete plan',
      deleteConfirm: 'Delete plan “{name}”? This cannot be undone.',
      deleteBlocked: {
        sold: 'Purchases exist; unlist instead of deleting',
        listed: 'Unlist before deleting'
      },
      empty: 'No pass plans yet',
      columns: {
        name: 'Plan',
        rating: 'Rating',
        price: 'Price',
        status: 'Status',
        purchases: 'Sold'
      },
      status: {
        listed: 'On sale',
        unlisted: 'Unlisted'
      },
      form: {
        rating: 'Rating',
        adultHint: 'Premium access is available only to users aged 18 or over.'
      }
    },
    decorations: {
      title: 'Decoration shop',
      description: 'Manage platform avatar frames and user titles, pricing and availability',
      create: 'New decoration',
      createTitle: 'New decoration',
      editTitle: 'Edit decoration',
      created: 'Decoration created',
      updated: 'Decoration saved',
      deleted: 'Deleted “{name}”',
      edit: 'Edit',
      delete: 'Delete',
      deleteTitle: 'Delete decoration',
      deleteConfirm: 'Delete decoration “{name}”? This cannot be undone.',
      deleteBlocked: {
        owned: 'Owned by users; unlist instead of deleting',
        listed: 'Unlist before deleting'
      },
      allKinds: 'All',
      empty: 'No decorations yet',
      columns: {
        preview: 'Preview',
        name: 'Name',
        price: 'Price',
        status: 'Status',
        owners: 'Owners'
      },
      status: {
        listed: 'On sale',
        unlisted: 'Unlisted'
      },
      form: {
        kind: 'Type',
        kindFixed: 'Type: {kind} (immutable after creation)',
        image: 'Frame image',
        imageHint: 'Square transparent PNG or WebP. The avatar occupies the center 74%, with the frame drawn around the outer ring.',
        uploadImage: 'Upload image',
        changeImage: 'Replace image',
        uploading: 'Uploading…',
        uploadFailed: 'Image upload failed',
        titleText: 'Title text',
        titleColor: 'Title color',
        preview: 'Preview'
      },
      errors: {
        title: 'Enter a title of at most {max} characters',
        color: 'Enter a color in #RRGGBB format',
        image: 'Upload the frame image'
      }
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
        lockedOn: 'Topic locked; new replies disabled',
        lockedOff: 'Topic unlocked; replies reopened',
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
        viewAccess: { PUBLIC: 'Public', SIGNIN: 'Members only', VIP: 'Active pass required' },
        postAccess: { ALL: 'Anyone can post', SIGNIN: 'Members can post', VIP: 'Pass holders can post', MODERATOR: 'Moderators only' },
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
        deleteHint: 'Delete category "{name}"? Its {count} board(s) will become uncategorised; the boards themselves are kept.',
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
    merchantApplications: {
      title: 'Merchant applications',
      description: 'Review onboarding requests. Approving opens the merchant and makes the applicant its owner.',
      empty: 'No applications in this queue',
      approve: 'Approve',
      reject: 'Reject',
      approved: 'Approved the application for {shop}',
      rejected: 'Rejected the application for {shop}',
      rejectTitle: 'Reject application',
      rejectHint: 'Say what is missing or does not qualify. The applicant reads this and fixes it.',
      rejectReason: 'Reason',
      reviewedBy: 'Reviewer UID {uid}',
      columns: {
        shopName: 'Shop name',
        intendedProducts: 'Planned products',
        applicant: 'Applicant',
        review: 'Review trail',
        actions: 'Actions'
      },
      status: { pending: 'Pending', approved: 'Approved', rejected: 'Rejected', withdrawn: 'Withdrawn' }
    },
    products: {
      title: 'Product moderation',
      description: 'Review submitted products, and edit, take down or delete listed items',
      empty: 'No products in this queue',
      approve: 'Approve',
      reject: 'Reject',
      suspend: 'Take down',
      reinstate: 'Reinstate',
      edit: 'Edit',
      delete: 'Delete',
      confirm: 'Confirm',
      approved: 'Approved {title}',
      rejected: 'Rejected {title}',
      suspended: 'Took down {title}',
      reinstated: 'Reinstated {title}; it returns to the merchant as a draft',
      edited: 'Saved changes to {title}',
      deleted: 'Deleted {title}',
      rejectTitle: 'Reject product',
      rejectHint: 'Say what does not qualify. The merchant reads this and fixes it.',
      suspendTitle: 'Take product down',
      suspendHint: 'The merchant cannot undo a takedown; only an admin can reinstate it. Give a reason.',
      reason: 'Reason',
      editTitle: 'Edit product',
      editHint: 'An admin edit is authoritative: it neither changes the status nor sends the product back to review.',
      deleteTitle: 'Delete product',
      deleteHint: 'This permanently deletes {title} and all of its variants. It cannot be undone.',
      reviewedBy: 'Decided by UID {uid}',
      merchantId: 'Merchant {id}',
      noSku: 'No variants',
      view: 'View details of “{title}”',
      imageCount: '{count} images',
      // Reviewers see exactly what buyers will: gallery, variants, specifications and details
      detail: {
        open: 'Details',
        close: 'Close',
        mainImage: 'Main',
        showcaseVideo: 'Showcase video',
        openImage: 'Open original image {index} in a new tab',
        noImage: 'No product images',
        reviewNote: 'Decision note: {note}',
        skus: 'Variants ({count})',
        skuImage: 'Image',
        skuName: 'Variant',
        price: 'Price',
        originalPrice: 'Compare-at',
        stock: 'Stock',
        unlimited: 'Unlimited',
        state: 'State',
        active: 'On sale',
        inactive: 'Disabled',
        listedAt: 'Listed {time}',
        reviewedAt: 'Decided {time}',
        noDescription: 'The merchant did not provide details'
      },
      skuSummary: '{total} variants · {active} on sale',
      columns: {
        product: 'Product',
        merchant: 'Merchant',
        skus: 'Variants',
        review: 'Decision trail',
        actions: 'Actions'
      },
      status: {
        draft: 'Draft',
        in_review: 'Pending',
        listed: 'On sale',
        rejected: 'Rejected',
        delisted: 'Unlisted by merchant',
        suspended: 'Taken down'
      },
      fields: {
        title: 'Title',
        subtitle: 'Subtitle',
        description: 'Details',
        coverUrl: 'Cover image URL',
        category: 'Category'
      },
      // An edit replaces the whole listing: the category must be prefilled and sent back, or every edit clears it
      category: {
        none: 'Uncategorised',
        path: '{parent} / {name}',
        loading: 'Loading categories…',
        loadFailed: 'Categories could not be loaded: saving keeps the product’s current category.',
        retired: 'The current category “{name}” is no longer shown on the storefront (it or its parent is inactive), so “Uncategorised” is preselected; after saving the product leaves it.',
        missing: 'The current category was deleted, so “Uncategorised” is preselected.'
      }
    },
    evaluations: {
      title: 'Reviews',
      // States the platform can only hide: operators looking for "delete" learn why it is missing
      description: 'Inspect product reviews across the site, filter low-score or photo reviews, and hide rule-breaking entries. The platform can only hide reviews, never delete or alter buyer text.',
      tabsLabel: 'Filter reviews by visibility',
      totalCount: '{count} in total',
      searchPlaceholder: 'Search review text or merchant reply…',
      focusLabel: 'Inspection focus',
      focus: { all: 'All reviews', negative: '1–2★ negative', with_images: 'With photos' },
      filters: {
        label: 'Filters',
        product: 'Product: {name}',
        user: 'Buyer: {name}',
        remove: 'Remove this filter'
      },
      onlyThisBuyer: 'Only reviews by this buyer',
      onlyThisProduct: 'Only reviews on this product',
      empty: 'No reviews match this filter',
      visibility: { all: 'All', visible: 'Public', hidden: 'Hidden' },
      columns: { evaluation: 'Review', author: 'Buyer', product: 'Product', status: 'Status & trail', actions: 'Actions' },
      authorUnknown: '(account deleted)',
      anonymous: 'Publicly anonymous',
      imported: 'Imported',
      systemDefault: 'Auto-positive',
      systemDefaultPlaceholder: 'Buyer did not write a review before the deadline; recorded as auto-positive',
      noContent: 'Star rating only, no written comment',
      merchantReplyLabel: 'Shop reply',
      photoCount: 'Includes {count} buyer photo(s)',
      productId: 'Product #{id}',
      hiddenBy: 'By UID {uid} · {date}',
      hiddenByActor: 'Hidden by {actor} on {date}',
      hide: 'Hide',
      unhide: 'Unhide',
      hideTitle: 'Hide review',
      hideHint: 'Hidden reviews leave the product page right away and stop counting toward its rating. The buyer sees this reason on their order.',
      presetsLabel: 'Common reasons',
      presets: {
        advertising: 'Advertising, external contact details or off-site solicitation',
        abuse: 'Personal attacks, harassment or abusive language',
        astroturfing: 'Coordinated review manipulation or fake transaction',
        inappropriateImage: 'Photos contain prohibited, graphic or infringing content',
        offTopic: 'Unrelated spam or meaningless flooding'
      },
      reason: 'Reason',
      reasonHint: 'Required, up to 200 characters; visible to the buyer on their order',
      hidden: 'Review hidden',
      unhidden: 'Review restored and public again'
    },
    categories: {
      title: 'Product categories',
      // States that deactivation keeps data — operators must not fear the toggle
      description: 'Maintain the two-level storefront catalog. Deactivated categories disappear from the storefront but keep their product assignments.',
      create: 'New category',
      empty: 'No categories yet',
      edit: 'Edit',
      activate: 'Activate',
      deactivate: 'Deactivate',
      delete: 'Delete',
      created: 'Created {name}',
      updated: 'Saved {name}',
      activated: 'Activated {name}',
      deactivated: 'Deactivated {name}; it is hidden from the storefront',
      deleted: 'Deleted {name}',
      deleteTitle: 'Delete category',
      deleteHint: 'Deleting {name} cannot be undone, but its products are not deleted — they fall back to uncategorised. Move or delete its sub-categories first.',
      columns: {
        name: 'Name',
        slug: 'Slug',
        parent: 'Parent',
        position: 'Order',
        status: 'Status',
        actions: 'Actions'
      },
      status: { active: 'Active', inactive: 'Inactive' },
      form: {
        createTitle: 'New category',
        editTitle: 'Edit category',
        slug: 'Slug',
        slugHint: 'Lowercase letters, digits and hyphens; used in URLs, so keep it stable',
        slugInvalid: 'Start with a lowercase letter or digit; only lowercase letters, digits and hyphens are allowed',
        displayName: 'Name',
        description: 'Description',
        parent: 'Parent category',
        root: 'Top-level category',
        position: 'Sort value (smaller first)'
      }
    },
    // Shared by the shop admin pages: statuses, payment methods, who acted, how amounts read
    commerce: {
      money: '¥{amount}',
      points: '{points} points',
      or: ' or ',
      none: '—',
      copy: 'Copy {label}',
      copied: '{label} copied',
      copyFailed: 'Could not copy; select it and copy by hand',
      unknownMerchant: 'Shop #{id}',
      unknownUser: '(account deleted)',
      userId: 'UID {id}',
      payNo: 'Payment no.',
      channelTradeNo: 'Channel trade no.',
      orderStatus: {
        PENDING_PAYMENT: 'Awaiting payment',
        PAID: 'To ship',
        SHIPPED: 'Shipped',
        FULFILLED: 'Completed',
        CANCELLED: 'Cancelled',
        REFUNDED: 'Refunded'
      },
      afterSaleType: { REFUND_ONLY: 'Refund only', RETURN_AND_REFUND: 'Return & refund' },
      afterSaleStatus: {
        REQUESTED: 'Awaiting shop reply',
        REJECTED: 'Rejected by shop',
        ESCALATED: 'Awaiting platform',
        AWAITING_RETURN: 'Awaiting return',
        RETURN_SHIPPED: 'Return in transit',
        REFUNDING: 'Refunding',
        REFUNDED: 'Refunded',
        WITHDRAWN: 'Withdrawn by buyer',
        CLOSED: 'Closed'
      },
      refundStatus: { PROCESSING: 'Processing', SUCCEEDED: 'Refunded', FAILED: 'Failed', UNKNOWN: 'Outcome unknown' },
      paymentStatus: { CREATED: 'Unpaid', PAID: 'Received', CLOSED: 'Closed', UNAPPLIED: 'To return', RETURNED: 'Returned' },
      paymentStatusHint: {
        CREATED: 'The payment link was issued; no money has arrived.',
        PAID: 'The money arrived and settled this order.',
        CLOSED: 'No money arrived; the link is closed and no longer checked.',
        UNAPPLIED: 'The money arrived after the order could no longer be paid (cancelled, or settled another way). It must be returned to the buyer.',
        RETURNED: 'The money that could not be applied was returned to the buyer.'
      },
      paymentMethod: { POINTS: 'Points', BALANCE: 'Balance', CASH: 'Online payment' },
      actor: { BUYER: 'Buyer', MERCHANT: 'Shop owner', ADMIN: 'Platform', SYSTEM: 'System' },
      merchantStatus: { ACTIVE: 'Trading', SUSPENDED: 'Suspended', CLOSED: 'Closed' },
      merchantAction: { SUSPEND: 'Suspension', REACTIVATE: 'Reactivation', CLOSE: 'Closure', CHANGE_TIER: 'Tier change' },
      withdrawalStatus: { REQUESTED: 'Queued', PROCESSING: 'Paying out', PAID: 'Paid', REJECTED: 'Rejected', CANCELLED: 'Cancelled' },
      payoutMethod: { ALIPAY: 'Alipay', BANK_CARD: 'Bank card' },
      timeline: {
        placed: 'Order placed',
        requested: 'Request filed',
        transition: '{from} → {to}',
        remark: '{status} · note',
        refundProgress: { RETRIED: 'Refund retried by the platform', FAILED: 'Refund did not go through', UNKNOWN: 'Refund outcome unclear' },
        empty: 'Nothing recorded yet'
      }
    },
    afterSales: {
      title: 'After-sales disputes',
      description: 'Decide the after-sales requests buyers escalated after the shop rejected them, and retry refunds that failed.',
      filterLabel: 'Filter after-sales by status',
      filters: { all: 'All' },
      totalCount: '{count} in total',
      empty: 'No after-sales requests match this filter',
      emptyEscalated: 'Nothing is waiting for a platform decision',
      decide: 'Decide',
      view: 'Details',
      back: 'Back',
      close: 'Close',
      timeline: 'History',
      columns: {
        order: 'Order no.',
        merchant: 'Shop',
        type: 'Type',
        status: 'Status',
        value: 'Refund amount',
        createdAt: 'Requested',
        dueAt: 'Due',
        actions: 'Actions'
      },
      detail: {
        title: 'After-sales · order {orderNo}',
        loadingTitle: 'After-sales details',
        loadFailed: 'The details could not be loaded. Close and try again.',
        escalatedHint: 'The buyer disputed the shop’s rejection and requested platform review. Verify both sides before deciding: siding with the buyer proceeds with the refund or return flow; denying closes the request.'
      },
      fields: {
        order: 'Order',
        buyer: 'Buyer',
        merchant: 'Shop',
        value: 'Refund amount',
        refundTo: 'back via {method}',
        createdAt: 'Requested',
        dueAt: 'Current deadline',
        closedAt: 'Finished',
        reason: 'Buyer’s reason',
        rejection: 'Shop’s rejection',
        denial: 'Platform’s denial',
        closing: 'Closing note',
        lastFailure: 'Why the last refund failed'
      },
      return: {
        title: 'Return',
        receiver: 'Send to',
        address: 'Address',
        tracking: 'Tracking',
        shippedAt: 'sent {time}',
        notShipped: 'The buyer has not sent it yet'
      },
      refunds: {
        title: 'Refunds',
        empty: 'No refund has been started yet',
        unknownHint: 'One refund has an unknown outcome: we do not know whether the channel paid it. Do not simply retry — the channel may not stop a second request for the same money. Check it on the refund desk against the channel trade number first.',
        openDesk: 'Open the refund desk',
        processingHint: 'A refund is being processed; waiting for the channel’s answer.',
        failedHint: 'Every refund so far failed and no money moved. Fix the cause, then retry.',
        failureReason: 'Reason: {reason}',
        startedAt: 'started {time}',
        finishedAt: 'concluded {time}'
      },
      uphold: {
        action: 'Side with buyer',
        confirm: 'Side with buyer',
        refundOnly: 'Refund only: confirming refunds {value} straight away the way it was paid ({method}). Cash goes through the payment channel; whether it worked shows up in this request’s refunds.',
        returnAndRefund: 'Return & refund: the buyer gets the shop’s return address and {value} is refunded once the shop confirms receipt (or the deadline passes). If the shop has no return address, nothing needs to be sent back and the refund starts right away.',
        note: 'Decision note (optional)',
        noteHint: 'Recorded in the history; the buyer and the shop can both see it'
      },
      deny: {
        action: 'Deny',
        confirm: 'Deny',
        hint: 'Denying closes this request. The buyer sees the reason you write.',
        note: 'Reason (required)',
        noteHint: 'Written to the buyer: why the platform does not back this refund'
      },
      retry: {
        action: 'Retry refund',
        confirm: 'Retry refund',
        hint: 'Every refund so far failed and no money moved. Fix the cause first (an unconfigured channel, or whatever the channel rejected), then retry; otherwise it will fail again.'
      },
      upheld: {
        refunded: 'Sided with the buyer; the money is back',
        awaitingReturn: 'Sided with the buyer; waiting for the buyer to send the item back',
        refunding: 'Sided with the buyer; the refund has started — see its outcome under refunds'
      },
      denied: 'Denied; the request is closed',
      retried: {
        refunded: 'Retried; the money is back',
        pending: 'Refund retried — see its outcome under refunds'
      }
    },
    refunds: {
      title: 'Refund checks',
      description: 'Settle refunds whose outcome is unknown or that failed, and return cash that arrived but could not be applied to its order.',
      tabsLabel: 'Refund queues',
      tabs: { unknown: 'Outcome unknown', failed: 'Failed', due: 'To return' },
      totalCount: '{count} in total',
      banner: {
        unknown: {
          title: 'Never simply retry a refund whose outcome is unknown',
          body: 'The refund request went out, but we do not know whether the channel paid it. The Epay refund API ignores our refund numbers, so a second request for the same money may not be stopped — the buyer could be paid twice. Look the payment up on the channel’s dashboard by its channel trade number first, then record what you found here.'
        },
        failed: {
          title: 'Failed: no money moved',
          body: 'The channel rejected the refund, or the payment channel is not configured. Once the cause is fixed, retry after-sales refunds from the after-sales details, and return unapplied cash from “To return”. If you already refunded it by hand on the channel’s dashboard, record it here as refunded by hand.'
        },
        due: {
          title: 'Money that arrived but could not be applied',
          body: 'These payments arrived after their order could no longer be paid (cancelled, or settled another way) and must go back to the buyer. The system returns never-refunded ones every 5 minutes; use “Return” here only when the automatic return failed and you have checked the payment.'
        }
      },
      columns: {
        refund: 'Refund',
        order: 'Order',
        payment: 'Payment',
        reason: 'Reason',
        createdAt: 'Started',
        actions: 'Actions'
      },
      empty: { unknown: 'No refunds with an unknown outcome', failed: 'No failed refunds', due: 'Nothing waiting to be returned' },
      afterSaleLink: 'View after-sales',
      unappliedSource: 'Returning unapplied cash',
      retryInAfterSale: 'Retry from after-sales',
      retryInDue: 'Go to “To return”',
      resolve: {
        action: 'Record outcome',
        title: 'Record the checked outcome',
        warningTitle: 'Check on the payment channel first, then record',
        warning: 'Look this payment up on the channel’s dashboard by the trade number below and see whether it has a refund. Recording it as refunded finishes the after-sales request and the order and cannot be undone; never record a guess.',
        refundNo: 'Refund no.',
        order: 'Order no.',
        value: 'Amount',
        reason: 'Reason',
        conclusion: 'What you found',
        options: {
          refunded: 'Refunded: the channel shows this refund',
          refundedManually: 'Refunded by hand on the channel’s dashboard',
          notRefunded: 'Not refunded: the channel shows no refund; the money is still there'
        },
        consequence: {
          refunded: {
            afterSale: 'The after-sales request finishes, the order becomes “Refunded” and the buyer is notified. This cannot be undone.',
            unapplied: 'The unapplied payment is marked as returned and the buyer is notified. This cannot be undone.'
          },
          notRefunded: {
            afterSale: 'You can then retry the refund from the after-sales details.',
            unapplied: 'You can then return it again from “To return”.'
          }
        },
        note: 'Evidence (required)',
        noteHint: 'What you saw on the channel’s dashboard, e.g. whether a refund exists, its time and amount (at most {max} characters)',
        confirm: 'Record',
        done: {
          refunded: {
            afterSale: 'Recorded as refunded: the after-sales request and order for {refundNo} are finished',
            unapplied: 'Recorded as refunded: the payment returned by {refundNo} is settled'
          },
          notRefunded: {
            afterSale: 'Recorded as not refunded: you can retry it from the after-sales details',
            unapplied: 'Recorded as not refunded: you can return it again from “To return”'
          }
        }
      },
      due: {
        columns: {
          payNo: 'Payment no.',
          order: 'Order',
          amount: 'Amount',
          channelTradeNo: 'Channel trade no.',
          paidAt: 'Arrived',
          actions: 'Actions'
        },
        orderLink: 'Order #{id}',
        return: 'Return',
        returnTitle: 'Return this payment by hand',
        returnWarning: 'The system returns these payments automatically every 5 minutes. Return one by hand only when the automatic return failed and you have checked on the channel that the money really has not gone back; if it already has a refund with an unknown outcome, settle that under “Outcome unknown” first or this will be refused.',
        returnConfirm: 'Return',
        returned: {
          succeeded: 'Returned {amount}',
          failed: 'The channel did not refund it: {reason}. No money moved; fix the cause and return it again.',
          unknown: 'The outcome is unknown and the refund moved to “Outcome unknown”: check it on the channel and record what you find.',
          processing: 'The refund has started; waiting for the channel’s answer.'
        }
      }
    },
    merchants: {
      title: 'Shops',
      description: 'Every shop on the site: suspend, reactivate, close, or change its commission tier. Every action is recorded, and the shop owner sees the reason for a suspension or closure.',
      filterLabel: 'Filter shops by status',
      filters: { all: 'All' },
      totalCount: '{count} in total',
      empty: 'No shops match this filter',
      shopId: 'Shop #{id}',
      commission: '{percent}% commission',
      commissionUnknown: 'Commission unknown',
      orders: 'Orders',
      reasonRequired: 'Reason (required)',
      reasonOptional: 'Reason (optional)',
      reasonHint: 'Kept in the shop’s history; the owner can see it',
      columns: {
        shop: 'Shop',
        owner: 'Owner',
        status: 'Status',
        tier: 'Tier & commission',
        actions: 'Actions'
      },
      actions: {
        SUSPEND: {
          action: 'Suspend',
          title: 'Suspend {name}',
          hint: 'While suspended the shop’s products leave the storefront, it takes no new orders and the owner cannot edit products; orders already paid must still ship and after-sales requests still need answers. You can reactivate it at any time.',
          confirm: 'Suspend',
          done: 'Suspended {name}'
        },
        REACTIVATE: {
          action: 'Reactivate',
          title: 'Reactivate {name}',
          hint: 'The shop’s listed products return to the storefront; it can take orders and edit products again.',
          confirm: 'Reactivate',
          done: '{name} is trading again'
        },
        CLOSE: {
          action: 'Close',
          title: 'Close {name}',
          warningTitle: 'Closing is final and cannot be undone',
          hint: 'A closed shop stops everything: products come down, no new orders, and the owner can no longer ship or answer after-sales requests; open after-sales requests move on by their deadlines and unfinished orders are handled by the platform.',
          acknowledge: 'I understand that {name} cannot be reopened once closed',
          confirm: 'Close shop',
          done: 'Closed {name}'
        }
      },
      tier: {
        action: 'Change tier',
        title: 'Change the commission tier of {name}',
        current: 'Now: {tier}, {commission}',
        hint: 'Commission applies to cash sales only; points payments are not charged.',
        select: 'New tier',
        loadFailed: 'Tiers could not be loaded; try again later',
        confirm: 'Change tier',
        done: '{name} is now on {tier}'
      },
      detail: {
        action: 'Details',
        title: '{name}',
        loadingTitle: 'Shop #{id}',
        loadFailed: 'The shop could not be loaded; its funds and history are still shown',
        owner: 'Owner {name}',
        close: 'Close'
      },
      funds: {
        title: 'Funds',
        openDesk: 'Open the payout desk',
        available: 'Available',
        withdrawing: 'Being withdrawn',
        withdrawn: 'Withdrawn',
        settledNet: 'Settled earnings',
        settledOrders: '{count} orders',
        commission: 'Commission charged',
        pending: 'Not yet settled',
        settledPoints: 'Points credited to the owner',
        loadFailed: 'Funds could not be loaded; try again later',
        hint: 'Available = settled earnings − being withdrawn − withdrawn. “Not yet settled” is paid but unsettled money: orders still in transit, under after-sales, or received less than 7 days ago. Points orders carry no commission and are credited to the owner in full on settlement.'
      },
      history: {
        title: 'History',
        empty: 'No actions recorded yet',
        loadFailed: 'History could not be loaded; try again later'
      }
    },
    withdrawals: {
      title: 'Payouts',
      description: 'Shops’ withdrawals are paid by hand outside the system: claim one and reveal the payout account, then record the transfer reference; reject what cannot be paid and the money returns to the shop’s available balance.',
      tabsLabel: 'Filter withdrawals by status',
      totalCount: '{count} in total',
      empty: {
        REQUESTED: 'No withdrawals waiting to be paid',
        PROCESSING: 'No withdrawals being paid out',
        PAID: 'No withdrawals paid yet',
        REJECTED: 'No rejected withdrawals',
        CANCELLED: 'No withdrawals cancelled by their shops'
      },
      columns: {
        withdrawalNo: 'No.',
        merchant: 'Shop',
        amount: 'Amount',
        account: 'Payout account',
        requestedAt: 'Requested',
        progress: 'Started / closed',
        handler: 'Handled by',
        reference: 'Transfer reference',
        rejectReason: 'Rejection reason',
        actions: 'Actions'
      },
      progress: {
        processing: 'Started {time}',
        PAID: 'Paid {time}',
        REJECTED: 'Rejected {time}',
        CANCELLED: 'Cancelled {time}'
      },
      handlerSelf: 'UID {id} (you)',
      takenByOther: 'Admin #{id} is paying this out (since {time})',
      start: 'Start payout',
      continue: 'Continue payout',
      reject: {
        action: 'Reject',
        title: 'Reject withdrawal {withdrawalNo}',
        consequence: 'Rejecting closes this withdrawal and returns the money to the shop’s available balance; the owner may request again. The owner will see your reason.',
        reason: 'Reason (required)',
        reasonHint: 'For the shop owner: why it cannot be paid, e.g. the account holder does not match the real name (at most {max} characters)',
        confirm: 'Reject',
        done: 'Rejected {withdrawalNo}; the money is back in the shop’s available balance'
      },
      payout: {
        title: 'Payout · {withdrawalNo}',
        warningTitle: 'Claim and view full payout account',
        warning: 'Confirming moves this withdrawal to “Paying out”: the shop owner can no longer cancel it, and only you can record the transfer reference or reject it. Closing this dialog keeps your claim active under “Paying out”.',
        claim: 'Claim and view account',
        loading: 'Fetching the payout account',
        claimedHint: 'You are paying out this withdrawal: the owner cannot cancel it, and only you can record the payment or reject it. Closing the window changes nothing; continue later from “Paying out”.',
        fields: {
          withdrawalNo: 'No.',
          merchant: 'Shop',
          amount: 'Amount',
          account: 'Payout account',
          method: 'Method',
          holder: 'Account holder',
          accountNo: 'Full account number',
          bank: 'Bank'
        },
        funds: {
          title: 'Check the shop’s funds',
          available: 'Available',
          withdrawing: 'Being withdrawn',
          loading: 'Fetching the shop’s funds',
          failed: 'The shop’s funds could not be loaded. This does not block the payout; check them later under Shops.',
          match: 'The amount being withdrawn is exactly this one.',
          mismatch: 'Being withdrawn ({withdrawing}) does not match this withdrawal’s amount ({amount}). A shop has at most one withdrawal open at a time — check the shop under Shops before paying.'
        },
        close: 'Close',
        back: 'Back',
        toPaid: 'Transferred — record reference',
        toReject: 'Reject',
        paid: {
          consequence: 'Recording closes this withdrawal as “Paid”; the owner is notified and sees the reference. This cannot be undone — make sure the money has gone out.',
          reference: 'Transfer reference or note (required)',
          referenceHint: 'The Alipay or bank transfer reference; the owner sees it and reconciliation relies on it (at most {max} characters)',
          confirm: 'Record payment',
          done: 'Payment recorded: {withdrawalNo}'
        },
        rejectWarning: 'Reject only if you are sure no money went out; if it did, record the transfer reference instead.'
      }
    },
    orders: {
      title: 'Orders',
      description: 'View marketplace orders, delivery progress, payments and after-sales records',
      filterLabel: 'Filter orders by status',
      filters: { all: 'All' },
      totalCount: '{count} in total',
      empty: 'No orders match this filter',
      notFound: 'No order with number {orderNo}',
      searchPlaceholder: 'Order number (exact)',
      filtersLabel: 'Filters',
      merchantFilter: 'Shop: {name}',
      removeFilter: 'Remove this filter',
      view: 'Details',
      unpaid: 'Unpaid',
      itemsOne: '{title} · {count} items',
      itemsMore: '{title} and more · {count} items',
      refundsDue: 'Payments to return',
      refundsDueCount: 'Payments to return ({count})',
      columns: {
        order: 'Order no.',
        merchant: 'Shop',
        items: 'Items',
        buyer: 'Buyer',
        total: 'Amount',
        status: 'Status',
        actions: 'Actions'
      },
      detail: {
        title: 'Order details',
        drawerSubtitle: 'Inspect items, delivery, cash payments, after-sales, and refund history',
        closeDrawer: 'Close order details',
        buyerUnknown: '(Deleted account)',
        back: 'Back to orders',
        missing: 'This order could not be found',
        orderNo: 'Order number',
        merchant: 'Shop',
        buyer: 'Buyer',
        total: 'Total',
        paymentMethod: 'Paid with',
        createdAt: 'Placed',
        paidAt: 'Paid',
        cancelled: 'Cancelled',
        lines: 'Items ({count} in total)',
        lineSku: 'Variant: {sku}',
        timeline: 'Order history',
        shipment: {
          title: 'Delivery',
          receiver: 'Recipient',
          address: 'Address',
          tracking: 'Tracking',
          shippedLabel: 'Shipped',
          shippedAt: 'shipped {time}',
          notShipped: 'Not shipped yet',
          note: 'Shipping note',
          confirmedAt: 'Receipt confirmed',
          none: 'No delivery details recorded (legacy order)'
        },
        payments: {
          title: 'Cash payments',
          paidLabel: 'Arrived',
          paidAt: 'arrived {time}',
          toDue: 'Go to “To return”',
          empty: 'No cash payment was ever started for this order'
        },
        afterSales: {
          title: 'After-sales',
          createdAt: 'requested {time}',
          decide: 'Decide',
          view: 'View',
          empty: 'No after-sales requests for this order'
        },
        refunds: {
          title: 'Refunds',
          forAfterSale: 'After-sales refund',
          forUnapplied: 'Returning unapplied cash',
          startedAt: 'started {time}',
          finishedAt: 'concluded {time}',
          failureReason: 'Reason: {reason}',
          toDesk: 'Open the refund desk',
          empty: 'No refunds for this order'
        }
      }
    },
    comments: {
      title: 'Comments',
      description: 'Comments on every work, newest first. Deleting one needs a reason, which its author sees in a notification.',
      tabsLabel: 'Comment status',
      tabs: { visible: 'Visible', pending: 'Pending', deleted: 'Deleted' },
      totalCount: '{count} in total',
      searchPlaceholder: 'Search comment text',
      columns: { comment: 'Comment', author: 'Author', article: 'Work', createdAt: 'Posted', deletion: 'Deletion', actions: 'Actions' },
      filters: {
        label: 'Filters',
        article: 'Work: {name}',
        user: 'Author: {name}',
        remove: 'Remove this filter'
      },
      onlyThisUser: 'Only comments by this user',
      onlyThisArticle: 'Only comments on this work',
      legacyGuest: 'Legacy guest',
      reply: 'Reply',
      parentFloor: 'Root comment',
      parentFallback: 'Replying to comment #{id}',
      parentDeleted: 'Original comment deleted',
      replyToUser: 'Replying to {name}',
      replies: '{count} replies',
      likes: '{count} likes',
      untitled: '(Untitled)',
      deletedBy: 'Deleted by {name} on {time}',
      legacyDeleted: 'Archived legacy deletion (no moderation record)',
      unknownModerator: 'a closed account',
      approve: 'Approve',
      approved: 'Comment approved and published',
      delete: 'Delete',
      deleted: 'Deleted {count} comment(s)',
      empty: { visible: 'No comments match', pending: 'No comments awaiting review', deleted: 'No deleted comments' },
      deleteDialog: {
        title: 'Delete comment',
        withReplies: 'This is a top-level comment; its {count} replies will be deleted with it.',
        presetsLabel: 'Common reasons',
        presets: {
          abuse: 'Personal attacks or harassment',
          advertising: 'Advertising or self-promotion',
          flooding: 'Flooding or meaningless content',
          spoiler: 'Unmarked spoilers',
          illegal: 'Illegal content'
        },
        reason: 'Reason',
        reasonHint: 'The author sees this in a notification',
        confirm: 'Delete'
      }
    },
    sanctions: {
      title: 'Mute',
      description: 'A muted user cannot post, reply or comment; the mute lifts itself when it ends.',
      durationLabel: 'Mute duration',
      duration: { days: '{count} days', forever: 'Permanent' },
      reason: 'Reason',
      reasonHint: 'The user sees this when they try to post',
      mute: 'Mute',
      remute: 'Mute again',
      remuteHint: 'Replaces the current mute; the duration starts now',
      unmute: 'Unmute',
      muted: 'User muted',
      unmuted: 'Mute lifted',
      activeUntil: 'Muted until {time}',
      activeForever: 'Muted until lifted by hand',
      activeReason: 'Reason: {reason}',
      notMuted: 'Not muted',
      protectedAccount: 'Staff accounts cannot be muted here',
      self: 'You cannot mute yourself',
      history: 'History',
      historyEmpty: 'No sanctions yet',
      record: { days: 'Muted for {count} days', forever: 'Muted permanently' },
      recordMeta: '{time} · by {operator}',
      noReason: 'No reason given',
      state: { active: 'Active', revoked: 'Lifted', expired: 'Expired' }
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
      noteRequired: 'Handling note (required)',
      targetActions: {
        deleteComment: {
          label: 'Delete this comment',
          hint: 'Replies under a top-level comment go with it; the author sees this note in a notification.',
          success: 'Report resolved and the comment deleted'
        },
        deleteReply: {
          label: 'Delete this reply',
          hint: 'Nested replies go with it; the note is kept in the forum moderation log.',
          success: 'Report resolved and the reply deleted'
        },
        hideTopic: {
          label: 'Hide this topic',
          hint: 'The topic disappears from the forum and can be restored in Forum; the note is kept in the moderation log.',
          success: 'Report resolved and the topic hidden'
        }
      },
      articleHint: 'Works are taken down or deleted from the review desk',
      openReviewDesk: 'Open review desk',
      handledBy: '{name} · {time}',
      resolveSuccess: 'Report resolved',
      muteAuthor: 'Also mute {name}',
      muteDefaultReason: 'Resolved from a report',
      muteSuccess: 'User muted',
      alreadyMuted: 'This user is already muted',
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
        title: 'Content status breakdown',
        subtitle: 'Distribution across content states',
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
        storageHint: 'Manage locations, credentials and connection tests',
        afterSales: 'After-sales disputes',
        afterSalesHint: 'Decide the after-sales requests buyers escalated',
        afterSalesPending: '{count} waiting for a platform decision',
        afterSalesClear: 'Nothing waiting for a platform decision',
        refunds: 'Refund checks',
        refundsHint: 'Settle refunds with an unknown outcome or that failed',
        refundsPending: '{count} refunds with an unknown outcome to check on the channel',
        refundsClear: 'No refunds with an unknown outcome',
        withdrawals: 'Payouts',
        withdrawalsHint: 'Pay shops by hand, record the reference or reject',
        withdrawalsPending: '{count} withdrawals waiting to be paid',
        withdrawalsClear: 'No withdrawals waiting to be paid'
      },
      contentTypes: { video: 'Video', music: 'Music', literature: 'Literature', gallery: 'Gallery', game: 'Game' }
    },
    users: {
      title: 'Users',
      subtitle: 'Search, adjust roles / status, modify balance and points',
      totalCount: '{count} users',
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
        banned: 'Banned',
        system: 'System'
      },
      detail: {
        title: 'User detail',
        backToList: 'Back to list',
        viewComments: 'View their comments',
        viewPublicProfile: 'Public profile',
        sectionProfile: 'Account info',
        systemAccount: 'This is a system placeholder account (such as the one that keeps guest comments from the old site). It does not belong to a person, cannot sign in and cannot be edited.',
        sectionWallet: 'Wallet overwrite',
        sectionWalletHint: 'Note: values entered here overwrite the account balance / points directly. Use Growth adjust to add or deduct deltas.',
        sectionGrowth: 'Growth & delta adjust',
        sectionGrowthHint: 'Add or deduct points or experience by +/- delta and recalculate level automatically.'
      },
      confirm: {
        profileTitle: 'Confirm high-impact account change',
        banMessage: 'Ban account "{name}"? The user will lose sign-in and interaction access.',
        promoteAdminMessage: 'Promote "{name}" to Administrator (ADMIN)? Administrators hold full site configuration and financial authority.',
        walletTitle: 'Confirm wallet overwrite',
        walletMessage: 'This directly overwrites the wallet values: balance {oldBalance} → {newBalance}, points {oldPoints} → {newPoints}. Proceed?'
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
    heroPicks: {
      title: 'Channel picks',
      description: 'Select standout works for each channel’s top Hero showcase, arrange their display order, and write editorial blurbs without altering the author’s summary.',
      channelTabsLabel: 'Select content channel',
      addWork: 'Add featured work',
      slotSummary: '{picked}/{max} picked · {slots} Hero slots',
      ruleHint: 'The {channel} Hero showcase displays the first {slots} visible curated works in order; any remaining slots are automatically backfilled from trending works in that channel.',
      emptyTitle: 'No editorial picks for {channel} yet',
      emptyDescription: 'The Hero showcase is currently filled automatically from top {slots} trending works. Add works below to curate specific titles and editorial blurbs.',
      primarySlot: 'Hero #{position}',
      reserveSlot: 'Queue #{position}',
      moveUp: 'Move up',
      moveDown: 'Move down',
      remove: 'Remove',
      authorSummaryPrefix: 'Author summary: ',
      unavailableBadge: 'Unavailable',
      unavailableHint: 'This work is no longer public, was taken down, or its author account is restricted; the public Hero will skip it automatically.',
      recommendationLabel: 'Editorial recommendation',
      recommendationPlaceholder: 'Write why editors recommend this work for the channel Hero showcase (falls back to author summary if left blank)',
      recommendationHint: 'Stored independently of the author summary and cleared when removed',
      unsavedHint: 'You have unsaved ordering or recommendation changes',
      upToDateHint: 'All changes saved (revision v{version})',
      resetChanges: 'Discard changes',
      save: 'Save channel picks',
      saving: 'Saving…',
      saved: 'Channel picks saved',
      loadFailed: 'Could not load channel picks',
      saveFailed: 'Could not save channel picks',
      searchFailed: 'Could not search published works',
      conflictHint: 'Another editor updated this channel’s picks. Reload the latest version before saving.',
      reloadLatest: 'Reload latest version',
      picker: {
        title: 'Add a {channel} pick',
        description: 'Searches published works in this channel. Up to {max} picks can be queued per channel.',
        searchPlaceholder: 'Search by work title…',
        searchAction: 'Search',
        fullHint: 'This channel already has the maximum of {max} picks. Remove an item first to add another.',
        empty: 'No published works matched your search',
        select: 'Select',
        alreadyPicked: 'Selected'
      },
      discardDialog: {
        title: 'Discard unsaved changes?',
        message: 'You have unsaved channel pick changes. Switching channels or reloading now will discard them.',
        confirm: 'Discard & continue'
      }
    },
    content: {
      title: 'Content review',
      description: 'Handle new submissions and revisions of published works, previewed the way readers will see them; works can also be taken down or deleted. Authors are notified of every outcome.',
      filterLabel: 'Content filter',
      keywordPlaceholder: 'Search by title…',
      totalCount: { queue: '{count} waiting', works: '{count} works' },
      views: { queue: 'Review queue', all: 'All works', published: 'Published', rejected: 'Rejected' },
      columns: {
        id: 'ID', title: 'Title', type: 'Type', subject: 'Submitted', author: 'Author', status: 'Status',
        submittedAt: 'Submitted at', updatedAt: 'Updated at', actions: 'Actions'
      },
      subject: { SUBMISSION: 'New submission', REVISION: 'Revision' },
      revisionStatus: { DRAFT: 'Unsubmitted revision', IN_REVIEW: 'Revision in review', REJECTED: 'Revision rejected' },
      actions: { review: 'Review', open: 'Open' },
      untitled: 'Untitled submission',
      noSummary: 'No summary provided',
      queueEmpty: 'The review queue is clear. Nothing is waiting for review.',
      loadingDetail: 'Loading the review desk…',
      feedback: {
        approved: '"{title}" was approved and is now public',
        rejected: '"{title}" was rejected and the reason sent to the author',
        revisionApproved: 'The revision of "{title}" was approved; the live version is updated',
        revisionRejected: 'The revision of "{title}" was rejected; the live version is unchanged',
        takenDown: '"{title}" was taken down and returned to the author',
        deleted: '"{title}" was deleted',
        revised: 'The moderator revision was saved and recorded in the review history'
      },
      review: {
        // Reason dialog shared by reject, take down and delete.
        reasonDialog: {
          category: 'Reason category',
          reason: 'Reason for the author',
          reasonPlaceholder: 'Point out the problem, where it is, and how to fix it',
          flaggedChaptersPrefix: 'Chapters needing changes: {chapters}\nDetails: ',
          cancel: 'Cancel',
          reject: { title: 'Reject submission', hint: 'Reject "{title}": the work goes back to the author, who receives the reason in a notification.', confirm: 'Reject' },
          rejectRevision: { hint: 'Reject the revision of "{title}": the live version stays as it is; the author receives the reason and can resubmit.' },
          takeDown: { title: 'Take down', hint: 'Take down "{title}": readers stop seeing it right away and the author can fix and resubmit it. The author receives the reason in a notification.', confirm: 'Take down' },
          delete: { title: 'Delete work', hint: 'Delete "{title}" together with its revision. This cannot be undone. The author receives the reason in a notification.', confirm: 'Delete' },
          codes: {
            CONTENT_QUALITY: 'Content quality', COPYRIGHT: 'Copyright / reposting', COMMUNITY_RULES: 'Community rules', MISSING_INFORMATION: 'Missing information',
            MEDIA_QUALITY: 'Media quality', BROKEN_LINK: 'Broken resources', SPAM: 'Spam / advertising', DUPLICATE: 'Duplicate submission', AUTHOR_REQUEST: 'Requested by the author'
          }
        },
        workbench: {
          rootLabel: 'Review desk',
          back: 'Back to the list',
          eyebrow: 'Content review',
          editTitle: 'Moderator revision',
          version: 'Version {version}',
          queueRemaining: '{count} left in the queue',
          startEditing: 'Revise',
          takeDown: 'Take down',
          delete: 'Delete',
          pending: { SUBMISSION: 'Submission waiting', REVISION: 'Revision waiting', none: 'Nothing waiting' },
          versions: { label: 'Version to view', proposed: 'Revision (submitted)', current: 'Live version' },
          lastRejection: 'This submission was rejected before. Last reason: {reason}',
          decision: {
            SUBMISSION: { heading: 'Decision', hint: 'Approving publishes the work immediately; rejecting sends the reason to the author.' },
            REVISION: { heading: 'Revision decision', hint: 'Approving replaces the live content with the revision; rejecting keeps the live version.' },
            reject: 'Reject',
            approve: 'Approve'
          }
        },
        // What a revision changes compared with the live version.
        changes: {
          heading: 'What this revision changes',
          hint: 'Compared item by item with the live version; switch versions below to look closer.',
          none: 'The revision matches the live version.',
          separator: ', ',
          colon: ': ',
          andMore: '{names} and {count} more',
          fromTo: '"{before}" → "{after}"',
          changed: 'Changed',
          reordered: 'Reordered',
          added: '{count} added',
          removed: '{count} removed',
          modified: '{count} changed',
          title: 'Title', summary: 'Summary', body: 'Body', cover: 'Cover', tags: 'Tags', taxonomy: 'Categories', downloads: 'Download permissions',
          rating: 'Rating', visibility: 'Visibility', details: 'Work details',
          fields: { albumTitle: 'Album title', albumArtist: 'Album artist', releaseDate: 'Release date', layoutStyle: 'Layout', developer: 'Developer', engine: 'Engine' },
          units: { episode: 'Episodes', track: 'Tracks', image: 'Gallery images', release: 'Game releases', chapter: 'Chapters' }
        },
        // Preview the way readers will see it.
        preview: {
          coverAlt: 'Cover',
          coverEmpty: 'No cover set',
          body: 'Body',
          introduction: 'Introduction',
          bodyEmpty: 'No body.',
          unavailable: 'File unavailable',
          unavailableFile: 'File #{id} is unavailable (quarantined, deleted or still processing)',
          video: { empty: 'No episodes.' },
          music: { empty: 'No tracks.' },
          game: {
            developer: 'Developer', engine: 'Engine', releaseDate: 'Release date', empty: 'No releases.', unnamedRelease: 'Unnamed release',
            releasesHeading: 'Releases & download resources',
            releasesSummary: '{releases} releases · {packages} packages · {links} external links',
            releaseResourceCount: '{packages} files · {links} links',
            extraDownloads: 'Additional downloadable files',
            showcaseHeading: 'Game showcase media ({count})',
            download: 'Download', extractionCode: 'Extraction code: {code}', noCode: 'No extraction code', noResources: 'This release has no resources.'
          },
          literature: {
            empty: 'This novel has no chapters yet.', toc: 'Contents', chapterNumber: 'Chapter {number}', words: '{count} words',
            overview: '{chapters} chapters · {words} words',
            changedCount: '{count} changed',
            flaggedCount: '{count} flagged',
            onlyChanged: 'Changed only ({count})',
            showToc: 'Show contents ({count})',
            hideToc: 'Hide contents',
            flagIssue: 'Flag issue',
            flagged: 'Flagged',
            loadMoreChapters: 'Load next {count} chapters ({remaining} remaining)',
            modes: { single: 'Single chapter', stream: 'Continuous stream' },
            diff: {
              toggle: 'Compare with live',
              removed: 'Live text',
              added: 'Revised text',
              expandUnchanged: 'Show {count} unchanged paragraphs'
            },
            loading: 'Loading the chapter…', loadFailed: 'The chapter could not be loaded', retry: 'Retry', emptyBody: 'This chapter has no text.',
            previous: 'Previous chapter', next: 'Next chapter',
            marks: { added: 'New', rewritten: 'Text changed', renamed: 'Renamed' }
          }
        },
        inspector: {
          work: {
            eyebrow: 'Work', cover: 'Cover (open the original)', coverEmpty: 'No cover set',
            coverUnavailable: 'Cover file #{id} is unavailable', summaryEmpty: 'No summary provided'
          },
          specs: {
            unset: 'Not specified',
            platforms: 'Platforms',
            developer: 'Developer',
            engine: 'Engine',
            releaseDate: 'First release',
            releaseCount: 'Releases',
            releaseCountValue: '{count} releases',
            versions: 'Versions',
            chapters: 'Chapters',
            chapterCountValue: '{count} chapters',
            wordCount: 'Total words',
            wordCountValue: '{count} words',
            readingTime: 'Reading time',
            readingMinutesValue: '~{minutes} min',
            ebookPolicy: 'Ebook download',
            albumTitle: 'Album',
            albumArtist: 'Album artist',
            musicReleaseDate: 'Release date',
            tracks: 'Tracks',
            trackCountValue: '{count} tracks',
            images: 'Images',
            imageCountValue: '{count} images',
            layoutStyle: 'Layout',
            layouts: { MASONRY: 'Masonry', GRID: 'Grid', SLIDESHOW: 'Slideshow' },
            episodes: 'Episodes',
            episodeCountValue: '{count} episodes'
          },
          author: { eyebrow: 'Author', publisherEyebrow: 'Publisher account', submissions: 'Works', rejected: 'Rejected' },
          basics: {
            eyebrow: 'Properties', type: 'Type', status: 'Status', visibility: 'Visibility', rating: 'Rating',
            createdAt: 'Created', updatedAt: 'Updated', publishedAt: 'Published', rejectionReason: 'Rejection reason: {reason}'
          },
          revision: {
            DRAFT: 'The author is working on a revision (not submitted)', IN_REVIEW: 'A revision is waiting for review', REJECTED: 'The revision was rejected; waiting for the author',
            updatedAt: 'Revision updated {date}', submittedAt: 'Submitted {date}'
          },
          checks: { eyebrow: 'Automatic checks', okTitle: 'Basic checks passed', okDescription: 'Nothing is missing and every file is available; quality and compliance still need a human decision.' },
          risk: {
            EMPTY_SUMMARY: { title: 'No summary', description: 'Lists and share cards have no overview; consider asking the author for one.' },
            MISSING_REQUIRED_MEDIA: { title: 'Main content missing', description: 'A video without episodes, music without tracks, a gallery without images, or a game with neither files nor links.' },
            MEDIA_NOT_READY: { title: 'Some files are unavailable', description: 'Some referenced files are still processing, failed or were quarantined. They are marked in the preview; approval is not advised yet.' },
            NO_CHAPTER: { title: 'No chapters', description: 'A novel needs at least one chapter to be approved.' },
            unknownTitle: 'Needs manual confirmation',
            unknownDescription: 'Check code returned by the server: {code}'
          },
          media: {
            eyebrow: 'Referenced files', hint: 'Every file the work references, including body images and attachments. Click a name to open it.', empty: 'No referenced files.', fallback: 'Asset #{id}',
            allRoles: 'All', expandAll: 'Show all {count} files', collapse: 'Show fewer'
          },
          roles: {
            COVER: 'Cover', GALLERY_IMAGE: 'Gallery image', GALLERY_THUMBNAIL: 'Gallery thumbnail', VIDEO: 'Video', POSTER: 'Poster',
            SUBTITLE: 'Subtitle', AUDIO: 'Audio', TRACK_COVER: 'Track cover', LYRICS: 'Lyrics file', GAME_PACKAGE: 'Game file',
            BODY_IMAGE: 'Body image', ATTACHMENT: 'Attachment', SOURCE: 'Source material', DOWNLOAD: 'Download', PROMOTION: 'Promotional'
          },
          mediaStatus: { UPLOADING: 'Uploading', PROCESSING: 'Processing', READY: 'Available', FAILED: 'Failed', QUARANTINED: 'Quarantined', DELETED: 'Deleted' },
          note: { label: 'Internal review note', hint: 'Recorded with the decision; only the review team can see it' },
          history: {
            eyebrow: 'Review history', empty: 'No review records yet.', reviewerFallback: 'Reviewer #{id}', internal: 'Internal: {note}', revision: 'Revision',
            actions: { APPROVE: 'Approved', REJECT: 'Rejected', REVISE: 'Moderator revision', TAKE_DOWN: 'Taken down', DELETE: 'Deleted' }
          }
        },
        // Moderator revision: correct the live content directly.
        moderatorEditor: {
          info: {
            eyebrow: 'Moderator revision', heading: 'Basics', hint: 'You are correcting the live content. The author and type cannot change; every revision is recorded in the review history.',
            title: 'Title', rating: 'Content rating', ratingHint: 'Controls reader rating access', visibility: 'Visibility', summary: 'Summary', tags: 'Tags', tagsHint: 'Separate tags with commas, up to 30', tagsLabel: 'Tags'
          },
          cover: {
            eyebrow: 'Cover', heading: 'Choose a cover', selectedAlt: 'Selected cover', empty: 'No cover', groupLabel: 'Cover',
            none: 'No cover', imageFallback: 'Image #{id}', noImages: 'This work has no image that can be used as a cover.',
            candidateCount: '{count} candidate images'
          },
          downloads: {
            heading: 'Download resources & access policies',
            hint: 'Configure download requirements per file or external link (allow / disable / sign-in / comment / pass), or attach extra downloadable files.'
          },
          media: { eyebrow: 'Files', heading: 'Attachments and references', hint: 'Add attachments or replace referenced files with new uploads' },
          game: {
            developer: 'Developer',
            engine: 'Engine',
            releaseDate: 'Release date (YYYY-MM-DD)',
            releaseDateInvalid: 'Use the YYYY-MM-DD format'
          },
          music: {
            albumTitle: 'Album title',
            albumArtist: 'Album artist',
            releaseDate: 'Release date (YYYY-MM-DD)'
          },
          gallery: {
            layoutStyle: 'Layout style'
          },
          chapters: {
            heading: 'Chapter content revision',
            hint: 'Select a chapter to fix its title or text; only modified chapters are updated on save.',
            selectLabel: 'Chapter to revise',
            chapterTitle: 'Chapter title',
            loading: 'Loading chapter content…',
            loadFailed: 'Could not load chapter content',
            modifiedBadge: 'Modified',
            dirtyCount: '{count} modified'
          },
          body: { eyebrow: 'Body', heading: 'Body', literatureHeading: 'Introduction' },
          note: 'Revision note',
          noteHint: 'Only the review team can see it: what changed and why',
          cancel: 'Cancel',
          save: 'Save revision'
        },
        downloadEditor: {
          batchLabel: 'Batch download policy',
          batchApply: 'Apply to all resources',
          ebookHint: 'Controls reader access when exporting EPUB / TXT / MOBI ebooks',
          linksHeading: 'External download links',
          filesHeading: 'Site resources & attached downloads',
          expandAll: 'Show all {count} download files',
          collapse: 'Show fewer',
          empty: 'No downloadable files configured yet. Use the button above to attach one.'
        },
        // Attachment editing and media replacement inside a moderator revision.
        mediaEditor: {
          attachments: {
            heading: 'Article attachments',
            hint: 'Add documentation, source material or downloadable resources.',
            role: 'Attachment purpose',
            add: 'Add attachment',
            replace: 'Replace attachment',
            remove: 'Remove {name}',
            empty: 'No editable attachment. Existing primary media is not removed here.',
            expandAll: 'Show all {count} attachments',
            collapse: 'Show fewer'
          },
          references: {
            heading: 'Media references',
            hint: 'Replace video, audio, image, subtitle, lyric or game package files; the new file must match the original kind.',
            undo: 'Undo',
            replace: 'Replace file',
            empty: 'This submission has no replaceable media reference.',
            expandAll: 'Show all {count} media references',
            collapse: 'Show fewer'
          },
          assetFallback: 'Asset #{id}',
          willReplace: 'Will be replaced by asset #{id}',
          role: {
            ATTACHMENT: 'Attachment', SOURCE: 'Source material',
            DOWNLOAD: 'Downloadable', PROMOTION: 'Promotional'
          },
          kind: {
            IMAGE: 'Image', VIDEO: 'Video', AUDIO: 'Audio',
            SUBTITLE: 'Subtitle', LYRICS: 'Lyrics', ARCHIVE: 'Archive', DOCUMENT: 'Document'
          },
          upload: {
            uploading: 'Uploading {name}…',
            done: '{name} uploaded. It takes effect once the revision is saved.',
            missingAsset: 'Upload finished but no asset id was returned',
            unsupported: '"{name}" cannot be attached: its format is not allowed by the upload settings',
            failed: 'File upload failed'
          }
        }
      }
    },
    recommendationMetrics: {
      scopeLabel: 'Placement', scopes: { ALL: 'All visible impressions', HOME: 'Home', VIDEO: 'Video', MUSIC: 'Music', GALLERY: 'Gallery', LITERATURE: 'Literature', GAME: 'Games', LEGACY: 'Legacy metrics' },
      title: 'Recommendation metrics',
      description: 'Combined impressions, clicks and click-through rates by recommendation reason across personalized home and section feeds, for evaluating recommendations and tuning ranking weights.',
      rangeLabel: 'Period',
      range: 'Last {days} days',
      period: '{from} – {to}',
      note: 'An impression requires at least half the card to be visible for one second, or a click. Counts are deduplicated by member, business day, section and work; clicks use the first impression reason. Only personalized members are counted. Legacy metrics are kept separately.',
      impressions: 'Impressions',
      clicks: 'Clicks',
      clickRate: 'CTR',
      byReason: 'By reason',
      daily: 'By day',
      empty: 'No data for this period yet',
      columns: {
        date: 'Date',
        reason: 'Reason',
        impressions: 'Impressions',
        clicks: 'Clicks',
        clickRate: 'CTR'
      },
      reasons: {
        FOLLOWING: 'Followed creators',
        INTEREST: 'Interest tags',
        SIMILAR: 'Viewed by the same people',
        TITLE: 'Same series (similar title)',
        TRENDING: 'Trending',
        FRESH: 'Newly published',
        DISCOVERY: 'Catalogue discovery'
      }
    },
    contentTags: {
      title: 'Tags',
      description: 'Review tags by usage, merge different spellings of the same thing into synonyms, and maintain the interest options offered to new users on the home page.',
      searchPlaceholder: 'Search tags',
      total: '{count} tags',
      empty: 'No matching tags',
      usage: '{count} works',
      aliasOf: 'Synonym of {name}',
      aliasCount: '{count} synonyms',
      aliasSeparator: ', ',
      noAliases: 'No synonyms',
      inOnboarding: 'Onboarding option',
      mergeInto: 'Make synonym of…',
      removeAlias: 'Remove synonym',
      aliasRemoved: '"{name}" is no longer a synonym. Works already moved stay where they are.',
      columns: {
        name: 'Tag',
        usage: 'Works',
        status: 'Synonyms',
        actions: 'Actions'
      },
      merge: {
        title: 'Make "{name}" a synonym',
        hint: 'Search for and pick the canonical tag (the most common, most accurate spelling). Only canonical tags can be picked; synonyms cannot.',
        searchPlaceholder: 'Type the canonical tag and press Enter',
        noCandidates: 'No canonical tags to pick',
        consequence: 'The {count} works tagged "{alias}" move to "{canonical}" right away, and "{alias}" entered later is replaced with "{canonical}". Removing the synonym does not move the works back.',
        confirm: 'Merge',
        done: '"{alias}" merged into "{canonical}"; {count} works moved'
      },
      options: {
        title: 'Interest onboarding options',
        hint: 'New users can pick a few of these the first time they open the home page, in this order. Without options no onboarding is shown. Add or remove them in the table below.',
        count: '{count} / {max}',
        empty: 'No options yet, so the home page shows no interest onboarding.',
        full: 'At most {max} interest options',
        join: 'Add to onboarding',
        leave: 'Remove from onboarding',
        moveEarlier: 'Move "{name}" earlier',
        moveLater: 'Move "{name}" later',
        remove: 'Remove "{name}" from onboarding'
      }
    },
    taxonomy: {
      title: 'Content taxonomy',
      description: 'Maintain classification dimensions and subcategory catalogs across videos, music, literature, galleries and games. Deactivating a term keeps existing work assignments intact.',
      typeFilter: 'Content domain',
      allTypes: 'All domains',
      catalogHint: 'The catalog is managed here. Deactivating a term preserves existing article assignments.',
      toolbarSummary: '{dimensions} dimensions · {terms} terms',
      dimensionTermCount: '{count} terms',
      dimensionPosition: 'Order {position}',
      selectTypeFirst: 'Select a content domain first',
      loadFailed: 'Could not load the taxonomy catalog',
      saveFailed: 'Could not save the taxonomy catalog',
      newDimension: 'New taxonomy dimension',
      newDimensionHint: 'A dimension represents one independent classification angle, such as genre, format or length.',
      editDimension: 'Edit dimension',
      editDimensionAction: 'Edit dimension',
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
      noTerms: 'This dimension has no terms yet. Use “New term” in the card header to add one.',
      parent: 'Parent term',
      root: 'Top level',
      childTerm: 'Child term',
      empty: 'No taxonomy dimensions in this channel yet',
      emptyHint: 'Each dimension defines one filtering angle (such as genre, format or length). Create a dimension to start building the catalog.',
      columns: { name: 'Term name', key: 'Key', parent: 'Parent', position: 'Order', status: 'Status', actions: 'Actions' },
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
      },
      deleteTitle: 'Delete rule',
      deleteConfirm: 'Saved rules are deleted immediately from the system and cannot be undone.'
    },
    system: {
      title: 'System settings',
      subtitle: 'Manage site info, feature modules, user and content policies in one place',
      allSettings: 'All settings',
      reset: 'Reset',
      entries: {
        'user-policy': { title: 'User policy', desc: 'Registration, verification and default account rules' },
        'content-policy': { title: 'Content policy', desc: 'Publishing review, comments and danmaku toggles' },
        'download-policy': { title: 'Download policy', desc: 'Login requirement and tiered rate limits (standard / pass)' },
        'upload-policy': { title: 'Upload settings', desc: 'Global extension allowlist or blocklist and size limits by media category' },
        'community-policy': { title: 'Community policy', desc: 'Posting, review and browsing permissions' },
        'mall-policy': { title: 'Mall policy', desc: 'Mall switch, listing review, points payment and minimum withdrawal' },
        'mall-payment': { title: 'Mall payment', desc: 'Top-up amounts, payment notices and Epay channels' },
        'site-basics': { title: 'Site basics', desc: 'Site identity, branding, filings and copyright' },
        'site-quotes': { title: 'Footer quotes', desc: 'Manage local quotes and optional sources; an empty library stays hidden' },
        'feature-modules': { title: 'Feature modules', desc: 'Control public content module entry points' },
        storage: { title: 'Storage', desc: 'Uploads, CDN and object storage configuration' },
        mail: { title: 'Mail', desc: 'SMTP service for verification and notifications' },
        'third-party-login': { title: 'Third-party login', desc: 'Configure QQ OAuth login and account binding' },
        announcement: { title: 'Announcement', desc: 'Configure the site-wide user announcement' },
        maintenance: { title: 'Maintenance', desc: 'Configure maintenance mode and notice' }
      },
      quotes: {
        add: 'Add quote', count: '{count} / {max} quotes', text: 'Quote {number}', source: 'Source (optional)',
        remove: 'Remove quote {number}', empty: 'No footer quotes configured yet. Use the button above to add one.',
        invalid: 'Use unique, non-empty quotes: at most 200 characters per quote, 80 per source, and 200 quotes.'
      },
      sensitivePlaceholder: 'Hidden for security; leave blank to keep unchanged',
      mailTest: {
        title: 'Send a test mail',
        description: 'Sends a real message with the saved settings. Sending it to the sender address itself is a good check.',
        recipient: 'Recipient',
        send: 'Send test mail',
        sending: 'Sending…',
        saveFirst: 'You have unsaved changes: the test uses the saved settings, so save first.',
        delivered: 'Sent. Check {recipient} (and its spam folder).',
        detail: 'Server said: {detail}',
        failure: {
          NOT_CONFIGURED: 'Mail is switched off or required fields are empty',
          CONNECTION: 'Could not reach the mail server: check the address and port, and that the server can reach the internet',
          TLS: 'The encrypted handshake failed: check that the encryption matches the port (SSL on 465, STARTTLS on 587)',
          AUTHENTICATION: 'SMTP authentication failed: check the username and password (some providers need an app password)',
          RECIPIENT_REJECTED: 'The mail server refused this recipient',
          OTHER: 'The mail was not sent'
        }
      },
      upload: {
        intro: 'The extension list applies to all uploads. Set sizes by media category; avatars and banners share the image limit. Lists contain supported formats only; unknown formats remain unavailable. Registered files are unaffected.',
        loading: 'Loading upload settings…', loadFailed: 'Could not load the upload settings', retry: 'Retry', saved: 'Upload settings saved',
        formats: 'Allowed formats', maxSize: 'Maximum size per file', ceiling: 'Up to {size}', equals: '= {size}',
        globalFormats: 'Global file extension rules', mode: 'Format list mode', allowlist: 'Allowlist', blocklist: 'Blocklist', blockedFormats: 'Blocked formats',
        allowlistHelp: 'Allow only selected formats. Switching modes preserves the currently allowed formats.',
        blocklistHelp: 'Block selected formats and allow the remaining supported formats. An empty list adds no restrictions.',
        effectiveFormats: 'Currently allowed: {formats}', allFormatsBlocked: 'All supported formats are blocked: new uploads are disabled across the site.',
        noFormats: 'The allowlist is empty: new uploads are disabled across the site.', sizeInvalid: 'Enter a whole number from 1 to {max}',
        imageNote: 'Cropped avatars, banners and shop avatars are uploaded as jpg. Keep jpg allowed globally. Site images are also checked for pixel dimensions.',
        resetCategory: 'Restore defaults', resetAll: 'Restore all defaults',
        categories: {
          image: { title: 'Images', desc: 'Work images, avatars, banners, post and comment images, shop images and theme backgrounds' },
          video: { title: 'Video', desc: 'Episodes of video works' },
          audio: { title: 'Audio', desc: 'Tracks of music works' },
          subtitle: { title: 'Subtitles', desc: 'Subtitle files for video episodes. Player previews read up to 10 MiB, independently of this upload limit.' },
          lyrics: { title: 'Lyrics', desc: 'Lyrics files for music tracks. Player previews read up to 256 KiB, independently of this upload limit.' },
          archive: { title: 'Game files', desc: 'Download files of game works' },
          document: { title: 'Document attachments', desc: 'Document attachments added from the review workbench' }
        }
      },
      status: { active: 'Active', presentation: 'Display only', planned: 'Planned', restartRequired: 'Restart required' },
      statusHelp: { active: 'Changes take effect at runtime.', presentation: 'Displayed for reference and cannot be saved.', planned: 'This setting is planned and is read-only.', restartRequired: 'Save is supported, but a service restart is required.' },
      sections: {
        site_basic: { title: 'Site basics', desc: 'Site name, logo, ICP filing and copyright' },
        feature_modules: { title: 'Feature modules', desc: 'Toggle content modules; disabled ones are hidden from the public nav' },
        user_policy: { title: 'Users & signup', desc: 'Registration switch, verification and default account policy' },
        content_policy: { title: 'Content & review', desc: 'Publishing review, comments and danmaku toggles' },
        download_policy: { title: 'Download policy', desc: 'Login requirement and rate limits for standard and pass users' },
        community_policy: { title: 'Community forum', desc: 'Posting, review and browsing permissions' },
        mall_policy: { title: 'Community mall', desc: 'Mall switch, listing review, points payment and minimum withdrawal' },
        mall_payment: { title: 'Mall payment', desc: 'Epay (cash) channel configuration' },
        storage_config: { title: 'Upload & storage', desc: 'Storage backend, CDN and object-storage credentials' },
        mail_config: { title: 'Mail service', desc: 'SMTP config (for verification codes / notifications)' },
        announcement: { title: 'Announcement & maintenance', desc: 'Site-wide announcement and maintenance mode' }
      },
      fields: {
        site_quotes: { enabled: 'Enable footer quotes', entries: 'Quote library' },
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
          sensitiveWords: 'Sensitive words'
        },
        download_policy: {
          requireLogin: 'Require login to download',
          userPerMinute: 'Standard · per minute',
          userPerHour: 'Standard · per hour',
          passPerMinute: 'Pass · per minute',
          passPerHour: 'Pass · per hour',
          ipPerHour: 'Per IP · per hour',
          linkHosts: 'Allowed domains for game cloud-drive links'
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
          requireProductReview: 'Review products before listing',
          allowPointsPayment: 'Allow points payment',
          minWithdrawAmount: 'Minimum withdrawal (CNY)'
        },
        mall_payment: {
          epayEnabled: 'Enable cash payment (epay)',
          epayAlipayEnabled: 'Enable Alipay', epayWechatEnabled: 'Enable WeChat Pay',
          rechargePresetAmounts: 'Preset top-up amounts (CNY)', rechargeNotice: 'Top-up notice',
          epayGateway: 'Epay gateway URL',
          epayPid: 'Merchant ID (PID)',
          epayMerchantPrivateKey: 'Merchant RSA private key',
          epayPlatformPublicKey: 'Platform RSA public key',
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
          mailEnabled: 'Send mail',
          smtpHost: 'SMTP server',
          smtpPort: 'SMTP port',
          smtpSecurity: 'Encryption',
          smtpAuth: 'SMTP authentication (SMTPAuth)',
          smtpUsername: 'SMTP username',
          smtpPassword: 'SMTP password',
          fromAddress: 'Sender address',
          fromName: 'Sender name',
          subjectPrefix: 'Subject prefix',
          footerText: 'Footer text'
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
          sensitiveWords: 'Blocks submissions containing matched terms across works, comments, forum posts, danmaku, product reviews, and account names; separate with newlines, commas, or semicolons'
        },
        download_policy: {
          requireLogin: 'When off, guests can download too (not recommended); rate limits are the core guard against hotlinking and scraping',
          ipPerHour: 'Cross-account: max downloads per hour from one IP, to stop multi-account scraping',
          linkHosts: 'One domain per line; subdomains are allowed automatically. Clear it to restore the built-in list of common cloud drives. Checked only when authors save a game; published links are not affected.'
        },
        community_policy: { dailyPostLimit: '0 means unlimited' },
        mall_policy: {
          // Spells out that it does not gate admin powers, so operators are not afraid to turn it off
          requireProductReview: 'When on, submitted products wait in the review queue; when off they go on sale directly. Either way admins can always edit, reject, take down and delete products.',
          minWithdrawAmount: 'A shop cannot request a withdrawal below this amount. Up to two decimals, at most 100000.'
        },
        mall_payment: {
          epayAlipayEnabled: 'Enable only channels activated for your merchant account. Buyers select a channel on this site.', epayWechatEnabled: 'Enable only channels activated for your merchant account. Buyers select a channel on this site.',
          rechargePresetAmounts: 'Enter up to 12 distinct amounts in display order, separated by commas. Use 0.01–50000 CNY and up to two decimal places. Leave blank for custom amounts only.', rechargeNotice: 'Plain text, up to 500 characters. New lines are preserved. Leave blank to hide the notice.',
          epayGateway: 'The epay-compatible gateway URL without a trailing slash; return and notify URLs are built from it by the backend.',
          epayMerchantPrivateKey: 'Signs SHA256WithRSA requests. PEM or Base64, at least 2048 bits. Stored encrypted; leave blank to keep.',
          epayPlatformPublicKey: 'Use the payment platform public key to verify notifications and responses, not the merchant public key.',
        },
        storage_config: {
          mediaUploadProvider: 'Changes apply to new upload sessions only. Existing sessions retain their provider. Credentials are configured through server environment variables.',
          mediaDeliveryMode: 'S3 presigning and the Worker gateway both issue short-lived grants. Deploy the branded Worker gateway before enabling that mode.',
          s3Endpoint: 'Supports Cloudflare R2, MinIO, and S3-compatible OSS/COS endpoints.',
          workerGatewayBaseUrl: 'For example https://bucket.eqmemory.cn, without an object path.'
        },
        announcement: { maintenanceMode: 'When enabled, only administrators can access the site; visitors and regular members see the maintenance page' },
        user_policy: {
          requireEmailVerification: 'New users must enter a code sent to their email before registering. Turn on and test mail delivery first; while this is on, nobody can register if mail stops working.'
        },
        mail_config: {
          mailEnabled: 'While off, no mail is sent: password recovery and email changes report that they are unavailable.',
          smtpPort: 'Usual pairs: SSL on 465, STARTTLS on 587.',
          smtpAuth: 'Sign in to the mail server with the username and password below before sending. Public mail services require it; only relays that trust the source address go without.',
          smtpPassword: 'Some providers expect an app password (authorization code) here instead of the account password.',
          subjectPrefix: 'Added before every subject, e.g. [EquestriaMemory].',
          footerText: 'Appended to every message, e.g. "This is an automated message, please do not reply".'
        }
      },
      opt: {
        role: { USER: 'User', EDITOR: 'Reviewer', MERCHANT: 'Merchant', VIP: 'VIP', ADMIN: 'Administrator' },
        storage: { local: 'Local', oss: 'Aliyun OSS', s3: 'S3-compatible storage' },
        delivery: { local: 'Backend-controlled stream', s3Presign: 'S3 presigned URL', workerGateway: 'Cloudflare Worker gateway' },
        level: { info: 'Info', warning: 'Warning', critical: 'Critical' },
        smtpSecurity: { SSL: 'SSL/TLS (usually port 465)', STARTTLS: 'STARTTLS (usually port 587)', NONE: 'None (internal relays only)' }
      }
    }
  }
}
