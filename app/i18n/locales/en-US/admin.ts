/**
 * Admin console copy. Mirror of zh-CN/admin.ts; see that file for namespace conventions.
 */
export default {
  admin: {
    brand: 'Admin Center',
    reviewBrand: 'Review Center',
    roles: {
      administrator: 'Administrator',
      editor: 'Reviewer'
    },
    moderation: {
      title: 'Moderation Hub',
      description: 'Unified queue for pending work submissions, forum topics, work comments, and moderator applications',
      switchLabel: 'Switch moderation queue',
      cover: {
        empty: 'No cover image set', unavailable: 'Cover preview unavailable', pickLibrary: 'Library',
        uploadCover: 'Upload cover', replaceUpload: 'Upload new', uploading: 'Uploading…', clearCover: 'Remove'
      },
      queues: {
        works: 'Work Submissions',
        topics: 'Forum Topics',
        comments: 'Comments',
        applications: 'Moderator Applications'
      }
    },
    nav: {
      breadcrumbLabel: 'Admin breadcrumbs',
      groups: {
        overview: 'Workspace',
        moderation: 'Moderation & Trust',
        governance: 'Users & Trust',
        content: 'Content & Community',
        community: 'Community',
        operations: 'Operations & Incentives',
        commerce: 'Commerce & Finance',
        system: 'System Settings'
      },
      items: {
        dashboard: 'Dashboard',
        moderationHub: 'Moderation Hub',
        users: 'Users',
        userList: 'User Directory',
        moderatorApplications: 'Moderator Applications',
        content: 'Works',
        contentList: 'Work Directory',
        heroPicks: 'Editorial Curation',
        comments: 'Comments',
        workComments: 'Work Comments',
        catalog: 'Categories & Tags',
        taxonomy: 'Work Categories',
        forumBoards: 'Forum Boards',
        forumBoardCategories: 'Board Categories',
        forumTags: 'Subjects & Tags',
        documentCategories: 'Document Categories',
        contentTags: 'Tags & Synonyms',
        documentation: 'User Documentation',
        documentList: 'Document Directory',
        documentEditor: 'Edit Document',
        contentSettings: 'Content settings',
        recommendationMetrics: 'Recommendations & Search',
        communityForum: 'Community Forum',
        forum: 'Topics',
        forumTopics: 'Topics',
        reports: 'Reports',
        communitySettings: 'Community settings',
        commerceSupply: 'Merchants & Products',
        commerceFinance: 'Orders & Finance',
        merchantApplications: 'Merchant Applications',
        merchants: 'Shops',
        merchantList: 'Shop Directory',
        products: 'Products',
        productList: 'Product Catalog',
        evaluations: 'Product Reviews',
        productCategories: 'Product Categories',
        orders: 'Orders',
        afterSales: 'After-sales disputes',
        refunds: 'Refund checks',
        withdrawals: 'Payouts',
        commerceSettings: 'Shop settings',
        platformIncentives: 'Growth & Benefits',
        growth: 'Growth Rules',
        decorations: 'Decoration Shop',
        contentPassPlans: 'Content Pass Plans',
        systemSettings: 'System Settings',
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
        priceHintPointsOnly: 'Points-only redemption. Enter a whole number from 1 to {max}.',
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
      title: 'Topic Management',
      description: 'Search and govern community topics with an inline full-page review and moderation workbench',
      boardsDescription: 'Maintain the unified board category tree, discussion boards, read/post thresholds, and moderators',
      categoriesDescription: 'Maintain top-level board groupings and display order',
      applicationsDescription: 'Review community moderator applications; approving grants moderation privileges on the target board',
      tabs: { topics: 'Topics', boards: 'Boards', categories: 'Categories', applications: 'Applications' },
      topics: {
        filterLabel: 'Filter topics by status',
        filters: {
          PENDING: 'Review Queue',
          all: 'All Topics',
          PUBLISHED: 'Published',
          REJECTED: 'Rejected',
          DELETED: 'Recycle Bin'
        },
        keywordPlaceholder: 'Search by title…',
        queueCount: '{count} pending',
        totalCount: '{count} topics',
        queueEmpty: 'No pending topics to review',
        columns: {
          id: 'ID',
          title: 'Title',
          board: 'Board',
          type: 'Type',
          author: 'Author',
          status: 'Status',
          stats: 'Stats',
          submittedAt: 'Submitted',
          createdAt: 'Published',
          actions: 'Actions'
        },
        status: {
          PUBLISHED: 'Published',
          PENDING: 'Pending',
          REJECTED: 'Rejected',
          DELETED: 'Deleted'
        },
        statsCell: '{replies} replies · {views} views',
        actions: {
          preview: 'Preview body',
          approve: 'Approve',
          reject: 'Reject',
          view: 'View',
          pin: 'Pin',
          pinBoard: 'Pin in board',
          pinGlobal: 'Promote to global pin',
          unpin: 'Unpin',
          feature: 'Feature',
          setFeatured: 'Mark as featured',
          unfeature: 'Remove featured',
          featuredBadge: 'Featured',
          lock: 'Lock',
          lockReplies: 'Lock replies',
          unlock: 'Unlock replies',
          lockedBadge: 'Locked',
          moreActions: 'More actions',
          takeDown: 'Take down',
          restore: 'Restore',
          delete: 'Delete'
        },
        drawer: {
          openPublic: 'Public page',
          pollTitle: 'Poll options',
          pollVoters: '{count} voters',
          types: {
            DISCUSSION: 'Discussion',
            QUESTION: 'Question'
          },
          viewAccess: {
            PUBLIC: 'Public',
            SIGNIN: 'Sign-in required',
            REPLY: 'Reply to unlock',
            VIP: 'Pass required'
          }
        },
        workbench: {
          rootLabel: 'Topic review and governance workbench',
          inspectorToggle: 'Topic details',
          closeInspector: 'Close topic details',
          back: 'Back to list',
          eyebrow: 'Topic Review',
          startEditing: 'Revise',
          queueRemaining: '{count} left in queue',
          tabs: { overview: 'Overview', history: 'History' },
          inspection: {
            open: 'Open', characters: '{count} chars',
            more: 'Load more', noHistory: 'No moderation history',
            actions: {
              APPROVE: 'Approved', REJECT: 'Rejected', TAKE_DOWN: 'Taken down', REVISE: 'Topic revised',
              RESTORE: 'Restored', DELETE: 'Moved to trash', MODERATE: 'Moderation updated', MOVE_BOARD: 'Board changed',
              ACCEPT_ANSWER: 'Answer accepted', HOME_HIGHLIGHT: 'Home highlights updated',
              pinBoard: 'Pinned to board', pinGlobal: 'Pinned globally', unpin: 'Unpinned', feature: 'Featured',
              unfeature: 'Unfeatured', lock: 'Replies locked', unlock: 'Replies unlocked', other: 'Topic updated'
            }
          },
          loadingDetail: 'Loading topic details…',
          bodyEmpty: 'No body content',
          deletedNoticeTitle: 'Topic is in the recycle bin',
          deletedNoticeHint: 'Hidden from the public; click Restore in the toolbar to reinstate.',
          authorBannedNotice: 'Author account is banned; this topic is masked on the public site.',
          poll: {
            optionCount: '{count} options',
            voters: '{count} voters',
            votersAndVotes: '{count} voters, {votes} votes',
            ended: 'Ended',
            endedAt: 'Ended {date}',
            endsAt: 'Ends {date}',
            voteShare: 'Percentages are shares of all votes cast.',
            kinds: {
              SINGLE: 'Single choice',
              MULTIPLE: 'Multiple choice',
              PK: 'VS poll'
            },
            votes: '{count} votes'
          },
          moderation: {
            eyebrow: 'Community controls'
          },
          info: {
            eyebrow: 'Overview',
            cover: 'Topic cover (click to view original)',
            coverTitle: 'Topic cover',
            coverHint: 'Click to open original',
            coverEmpty: 'No cover image',
            labels: 'Topic & tags',
            reactions: 'Saves & score',
            board: 'Board',
            type: 'Type',
            solved: 'Solved',
            viewAccess: 'Topic visibility',
            publishAccess: 'Visibility after publication',
            engagement: 'Engagement'
          },
          author: {
            eyebrow: 'Author',
            uid: 'UID {id}',
            level: 'Lv.{level}',
            favorites: 'Favorites',
            score: 'Score'
          },
          editor: {
            contentHeading: 'Topic Metadata & Body',
            title: 'Topic title',
            viewAccess: 'Read access',
            topicPlaceholder: 'Without #, e.g. WinterFest',
            tags: 'Tags',
            tagPlaceholder: 'Press Enter to add, up to 5',
            bodyLabel: 'Body',
            coverHeading: 'Topic cover',
            myImages: 'My public images',
            topicImages: 'Topic images',
            note: 'Revision details',
            noteHint: 'Briefly describe changes and reasons (internal only)'
          },
          decision: {
            heading: 'Review decision',
            hint: 'Approving publishes the topic immediately; rejecting hides it and notifies the author.'
          }
        },
        pinScopes: { NONE: 'Not pinned', BOARD: 'Board pin', GLOBAL: 'Global pin' },
        rejectTitle: 'Reject topic',
        rejectPlaceholder: 'Rejection reason (sent to the author)',
        takeDownTitle: 'Take down topic',
        takeDownHint: 'Taking down "{title}" removes it from public listings and returns it to the author with your explanation.',
        takeDownPlaceholder: 'Explain what needs to be changed (required, sent to the author)',
        takeDownConfirm: 'Confirm take down',
        reasonPlaceholder: 'Moderation note (optional, audited)',
        approveSuccess: 'Approved and published',
        rejectSuccess: 'Rejected',
        pinned: { NONE: 'Unpinned', BOARD: 'Pinned in board', GLOBAL: 'Pinned site-wide' },
        featuredOn: 'Marked as featured',
        featuredOff: 'Featured mark removed',
        lockedOn: 'Topic locked; new replies disabled',
        lockedOff: 'Topic unlocked; replies reopened',
        takeDownSuccess: 'Taken down and returned to author',
        reviseSuccess: 'Topic revision saved',
        restoreSuccess: 'Restored',
        deleteSuccess: 'Moved to recycle bin',
        empty: 'No topics match the filters'
      },
      boards: {
        create: 'New board',
        allCategories: 'All categories',
        categoryBadge: 'Category',
        addBoard: 'Add board',
        expandAll: 'Expand all',
        collapseAll: 'Collapse all',
        expandCategory: 'Expand {name}',
        collapseCategory: 'Collapse {name}',
        boardsCount: '{count} boards',
        columns: {
          id: 'ID',
          board: 'Category & Board',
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
          icon: 'Board icon',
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
          slugPlaceholder: 'e.g. tech-talk, lowercase/digits/hyphens',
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
        filters: { PENDING: 'Review Queue', ALL: 'All Applications', APPROVED: 'Approved', REJECTED: 'Rejected' },
        queueCount: '{count} pending',
        count: '{count} total',
        queueEmpty: 'No pending moderator applications',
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
        revokeConfirmTitle: 'Remove moderator?',
        revokeConfirmMessage: 'Remove {user} as a moderator of "{board}"? They will immediately lose moderation permissions for this board.',
        searchLabel: 'Search users',
        searchHint: 'Type a nickname or username, then appoint from the results'
      },
      tags: {
        title: 'Subjects & Tags',
        description: 'Govern cross-board #subjects and topic tags: pin official subjects, fix typos, merge duplicates, and purge unused entries',
        createTopic: 'New subject',
        purgeUnused: 'Purge unused',
        searchPlaceholder: 'Search subject or tag name…',
        tabs: {
          TOPIC: '#Subjects',
          TAG: 'Topic Tags',
          UNUSED: 'Unused'
        },
        count: {
          TOPIC: '{count} subjects',
          TAG: '{count} tags',
          UNUSED: '{count} unused'
        },
        empty: {
          TOPIC: 'No matching #subjects',
          TAG: 'No matching topic tags',
          UNUSED: 'No unused subjects or tags with zero posts'
        },
        columns: {
          name: 'Name',
          usage: 'Linked Topics',
          createdAt: 'Created',
          actions: 'Actions'
        },
        badges: {
          pinned: 'Pinned',
          TOPIC: '#Subject',
          TAG: 'Tag'
        },
        usageCell: {
          publishedOnly: '{published} public',
          withTotal: '{published} public · {total} total'
        },
        actions: {
          pin: 'Pin',
          unpin: 'Unpin',
          rename: 'Rename',
          merge: 'Merge…',
          delete: 'Delete'
        },
        form: {
          createTitle: 'New #Subject',
          renameTopicTitle: 'Rename #Subject “#{name}”',
          renameTagTitle: 'Rename Tag “#{name}”',
          createHint: 'Omit the leading #. Pinned subjects appear at the top of Popular Subjects and the composer picker even before the first post.',
          renameHint: 'Renaming updates all linked topics and search indexes immediately. Use Merge if the target name already exists.',
          nameLabel: 'Name',
          namePlaceholder: 'Enter name (up to 24 characters)',
          pinnedLabel: 'Pin as featured subject',
          pinnedHint: 'Highlight at the top of the community sidebar and post subject picker to guide participation',
          confirmCreate: 'Create subject',
          confirmRename: 'Save name'
        },
        merge: {
          topicTitle: 'Merge #Subject “#{name}”',
          tagTitle: 'Merge Tag “#{name}”',
          hint: 'Search and choose the target entry to keep. All linked topics will move to the target and the source entry will be removed.',
          searchPlaceholder: 'Search target name…',
          usage: '{total} linked topics ({published} public)',
          noCandidates: 'No matching entries of the same type found',
          consequence: 'Move {count} linked topics from “#{source}” into “#{target}” and remove “#{source}”.',
          confirm: 'Confirm merge'
        },
        deleteDialog: {
          title: 'Delete “#{name}”',
          hintWithUsage: 'This detaches the label from {count} linked topics without deleting the topics themselves. This cannot be undone.',
          hintUnused: 'This entry has no linked topics. Permanently delete it?',
          confirm: 'Confirm delete'
        },
        purgeDialog: {
          title: 'Purge all unused entries',
          hint: 'Permanently remove all unpinned #subjects and topic tags that have zero linked topics.',
          confirm: 'Purge now'
        },
        toasts: {
          created: 'Created subject “#{name}”',
          renamed: 'Renamed to “#{name}”',
          pinned: 'Pinned “#{name}” as featured',
          unpinned: 'Unpinned “#{name}”',
          merged: 'Merged “#{source}” into “#{target}” ({count} topics moved)',
          deleted: 'Deleted “#{name}”',
          purged: 'Purged {count} unused entries'
        }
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
        breadcrumb: 'Order details',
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
      description: 'Patrol and govern comments on works, forum topic replies, and marketplace product reviews in one place.',
      scopeLabel: 'Comment categories',
      scopes: {
        works: 'Work Comments',
        forum: 'Topic Replies',
        commerce: 'Product Reviews'
      },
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
    forumReplies: {
      description: 'Patrol main-floor and nested forum replies across all topics, highlight standout answers, and audit deletions.',
      tabsLabel: 'Reply status',
      tabs: { PUBLISHED: 'Visible', DELETED: 'Deleted' },
      totalCount: '{count} in total',
      searchPlaceholder: 'Search reply content or topic title…',
      columns: {
        reply: 'Reply',
        author: 'Author',
        topic: 'Topic',
        createdAt: 'Posted',
        deletion: 'Deletion',
        actions: 'Actions'
      },
      filters: {
        label: 'Filters',
        topic: 'Topic: {name}',
        user: 'Author: {name}',
        remove: 'Remove this filter'
      },
      onlyThisUser: 'Only replies by this user',
      onlyThisTopic: 'Only replies in this topic',
      floorBadge: '#{floor}',
      subReplyBadge: 'Sub-reply',
      parentFloorRef: 'Replying to #{floor}',
      parentFallback: 'Replying to #{id}',
      parentDeleted: 'Original floor deleted',
      replyToUser: 'Replying to {name}',
      childReplies: '{count} sub-replies',
      reactions: '{count} likes',
      imageOnly: '(Image-only reply, {count} image(s))',
      photoAlt: 'Reply attachment {index}',
      highlightedBadge: 'Highlighted',
      acceptedBadge: 'Accepted Answer',
      acceptedProtectedHint: 'Accepted answers cannot be deleted directly',
      highlight: 'Highlight',
      unhighlight: 'Unhighlight',
      highlightedToast: 'Marked as highlighted reply',
      unhighlightedToast: 'Removed highlight mark',
      delete: 'Delete',
      deletedToast: 'Reply deleted',
      deletedBy: 'Deleted by {name} on {time}',
      legacyDeleted: 'Deleted (no backoffice audit trail)',
      unknownModerator: 'a closed account',
      empty: {
        PUBLISHED: 'No topic replies match',
        DELETED: 'No deleted topic replies'
      },
      deleteDialog: {
        title: 'Delete topic reply',
        withChildren: 'This is a main floor reply; its {count} nested replies will be deleted with it.',
        presetsLabel: 'Common reasons',
        presets: {
          abuse: 'Personal attacks or harassment',
          advertising: 'Advertising or external spam',
          flooding: 'Flooding or meaningless posts',
          offTopic: 'Off-topic disruption',
          illegal: 'Illegal content'
        },
        reason: 'Reason',
        reasonHint: 'Required; recorded in the forum moderation audit trail',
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
      batchResolveSiblings: 'Also close the other {count} open report(s) on this page targeting the same item',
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
        takeDownTopic: {
          label: 'Take down and return this topic',
          hint: 'The topic is removed from public listings and returned to the author with this note.',
          success: 'Report resolved and the topic taken down'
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
      close: 'Close',
      policySettings: 'Policy settings',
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
      sectionSwitch: 'Section switch',
      statusFilterTabs: 'Status filter',
      dataTable: 'Data table',
      noPermission: 'Current account is not an admin',
      saveSuccess: 'Saved',
      deleteSuccess: 'Deleted',
      operationSuccess: 'Done',
      operationFailed: 'Operation failed'
    },
    dashboard: {
      title: 'Dashboard',
      subtitle: 'Unified pending task dispatch, platform metrics and quick shortcuts',
      updatedAt: 'Updated {time}',
      todos: {
        title: 'Pending Tasks Dispatch',
        subtitle: 'Live pending reviews and governance tasks across modules — click to jump directly',
        allClear: 'All queues clear',
        pendingBadge: '{count} pending',
        clearHint: 'No pending items right now',
        works: 'Pending Works',
        worksHint: 'New submissions and revisions waiting for review',
        topics: 'Pending Topics',
        topicsHint: 'Forum topics waiting for moderation',
        comments: 'Pending Comments',
        commentsHint: 'Comments on works waiting for approval',
        reports: 'Open Reports',
        reportsHint: 'Cross-site reports awaiting resolution',
        moderatorApps: 'Moderator Applications',
        moderatorAppsHint: 'Pending forum board moderator requests',
        commerceSupply: 'Merchants & Products',
        commerceSupplyHint: 'Applications {merchants} · Products {products}'
      },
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
        breadcrumb: 'User details',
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
      title: 'Editorial Curation',
      description: 'Curate top Hero showcases across all five content channels and community forum highlights in one place',
      communityTab: 'Community',
      channelTabsLabel: 'Select curation channel',
      addWork: 'Add featured work',
      addTopic: 'Add featured topic',
      slotSummary: '{picked}/{max} picked · {slots} Hero slots',
      ruleHint: 'The {channel} Hero showcase displays the first {slots} visible curated works in order; any remaining slots are automatically backfilled from trending works in that channel.',
      communityRuleHint: 'The Community showcase rotates up to {slots} visible public topics in order; the section collapses automatically when empty, and scheduled, expired, or non-public topics are skipped.',
      emptyTitle: 'No editorial picks for {channel} yet',
      emptyDescription: 'The Hero showcase is currently filled automatically from top {slots} trending works. Add works below to curate specific titles and editorial blurbs.',
      communityEmptyTitle: 'No editorial picks for Community yet',
      communityEmptyDescription: 'The community home currently hides the highlights showcase. Add published topics below to curate editorial blurbs and display schedules.',
      communityTopicMeta: 'Community topic',
      primarySlot: 'Hero #{position}',
      reserveSlot: 'Queue #{position}',
      moveUp: 'Move up',
      moveDown: 'Move down',
      remove: 'Remove',
      authorSummaryPrefix: 'Author summary: ',
      unavailableBadge: 'Unavailable',
      unavailableHint: 'This work is no longer public, was taken down, or its author account is restricted; the public Hero will skip it automatically.',
      communityUnavailableHint: 'This topic is not currently publicly readable; the community showcase will skip it until public visibility is restored.',
      recommendationLabel: 'Editorial recommendation',
      recommendationPlaceholder: 'Write why editors recommend this work for the channel Hero showcase (falls back to author summary if left blank)',
      recommendationHint: 'Stored independently of the author summary and cleared when removed',
      communityRecommendationPlaceholder: 'Optional editorial recommendation shown on the community highlight card (up to 160 characters)',
      communityRecommendationHint: 'Stored independently of the post excerpt and cleared when removed',
      scheduleToggle: 'Display schedule (optional)',
      scheduleActiveBadge: 'Scheduled',
      scheduleClear: 'Clear schedule',
      unsavedHint: 'You have unsaved ordering or recommendation changes',
      upToDateHint: 'All changes saved (revision v{version})',
      communityUpToDateHint: 'All changes saved',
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
      communityPicker: {
        title: 'Add a Community highlight',
        description: 'Searches published community topics. Up to {max} highlights can be queued in order.',
        searchPlaceholder: 'Search by topic title…',
        fullHint: 'Community highlights already reached the maximum of {max} topics. Remove an item first to add another.',
        empty: 'No published topics matched your search'
      },
      discardDialog: {
        title: 'Discard unsaved changes?',
        message: 'You have unsaved channel pick changes. Switching channels or reloading now will discard them.',
        confirm: 'Discard & continue'
      }
    },
    content: {
      title: 'Works Management',
      description: 'Search and maintain works across all five content types, with deep review and revision workbench access',
      filterLabel: 'Content filter',
      keywordPlaceholder: 'Search by title…',
      totalCount: { queue: '{count} waiting', works: '{count} works' },
      views: { queue: 'Review queue', all: 'All works', published: 'Published', rejected: 'Rejected' },
      allTypes: 'All sections',
      allSubjects: 'All submissions',
      columns: {
        id: 'ID', title: 'Title', type: 'Type', subject: 'Submitted', author: 'Author', status: 'Status',
        submittedAt: 'Submitted at', updatedAt: 'Updated at', actions: 'Actions'
      },
      subject: { SUBMISSION: 'New submission', REVISION: 'Revision' },
      revisionStatus: { DRAFT: 'Unsubmitted revision', IN_REVIEW: 'Revision in review', REJECTED: 'Revision rejected' },
      actions: { review: 'Review', open: 'Open' },
      literatureScale: '{chapters} ch · {words} words',
      literatureChaptersOnly: '{chapters} chapters',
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
          version: 'Version {version}',
          queueRemaining: '{count} left in the queue',
          moreActions: 'More actions',
          inspectorToggle: 'Work details',
          closeInspector: 'Close work details',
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
          heading: 'Revision changes',
          none: 'The revision matches the live version',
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
          units: { episode: 'Episodes', track: 'Tracks', image: 'Gallery images', release: 'Game releases', showcase: 'Showcase media', chapter: 'Chapters' }
        },
        // Preview the way readers will see it.
        preview: {
          coverAlt: 'Cover',
          coverEmpty: 'No cover set',
          body: 'Body',
          introduction: 'Introduction',
          bodyEmpty: 'No body content',
          unavailable: 'File unavailable',
          unavailableFile: 'File #{id} is unavailable (quarantined, deleted or still processing)',
          video: {
            empty: 'No episodes.',
            episodesTitle: 'Episodes',
            episodeFallback: 'Episode {number}',
            prevEpisode: 'Previous episode',
            nextEpisode: 'Next episode',
            expandAll: 'Expand all',
            collapseList: 'Collapse',
            subtitlesCount: '{count} subs'
          },
          music: { empty: 'No tracks.' },
          game: {
            developer: 'Developer', engine: 'Engine', releaseDate: 'Release date', empty: 'No releases.', unnamedRelease: 'Unnamed release',
            releasesHeading: 'Releases & download resources',
            releasesSummary: '{releases} releases · {packages} packages · {links} external links',
            releaseResourceCount: '{packages} files · {links} links',
            extraDownloads: 'Extra file',
            showcaseHeading: 'Game showcase media ({count})',
            download: 'Download', extractionCode: 'Code {code}', codeCopied: 'Copied {code}', noCode: 'No extraction code', noResources: 'This release has no resources.',
            versionFallback: 'Release {number}',
            marks: { added: 'New', modified: 'Updated' }
          },
          literature: {
            empty: 'This novel has no chapters yet.', toc: 'Contents', chapterNumber: 'Chapter {number}', words: '{count} words',
            overview: '{chapters} chapters · {words} words',
            changedCount: '{count} changed',
            flaggedCount: '{count} flagged',
            onlyChanged: 'Changed only ({count})',
            showAllChapters: 'All chapters ({count})',
            nextChanged: 'Next change',
            showToc: 'Contents ({count})',
            hideToc: 'Close contents',
            tocTrigger: 'Contents · {current}/{total}',
            tocSearchPlaceholder: 'Search chapter titles…',
            tocSortAsc: 'Ascending',
            tocSortDesc: 'Descending',
            tocNoMatch: 'No matching chapters',
            readProgress: 'Read {read}/{total}',
            revisionSummary: '{added} new · {modified} edited · {words} words in changed chapters',
            forewordHeading: 'Foreword & Reading Guide',
            forewordShow: 'Show foreword',
            forewordHide: 'Hide foreword',
            radar: {
              image: 'Images',
              link: 'External link',
              hidden: 'Gated block',
              short: 'Short'
            },
            typography: {
              button: 'Aa',
              ariaLabel: 'Reader typography preferences',
              heading: 'Typography',
              fontFamily: 'Font',
              sans: 'Sans',
              serif: 'Serif',
              fontSize: 'Size',
              sizes: { sm: 'S', md: 'M', lg: 'L', xl: 'XL' },
              lineSpacing: 'Spacing',
              spacings: { compact: 'Tight', normal: 'Balanced', relaxed: 'Relaxed' },
              reset: 'Reset'
            },
            flagIssue: 'Flag',
            flagged: 'Flagged',
            loadMoreChapters: 'Load next {count} chapters ({remaining} remaining)',
            modes: { single: 'Single', stream: 'Stream' },
            diff: {
              toggle: 'Diff',
              removed: 'Live text',
              added: 'Revised text',
              expandUnchanged: 'Show {count} unchanged paragraphs'
            },
            loading: 'Loading the chapter…', loadFailed: 'The chapter could not be loaded', retry: 'Retry', emptyBody: 'No chapter content',
            previous: 'Previous chapter', next: 'Next chapter',
            keyboardHint: 'Use ← / → keys to switch chapters',
            marks: { added: 'New', rewritten: 'Text changed', renamed: 'Renamed' }
          }
        },
        inspector: {
          tabs: { overview: 'Overview', media: 'Files', history: 'History', label: 'Inspector views' },
          work: {
            eyebrow: 'Work', cover: 'Cover (open the original)', coverTitle: 'Work cover', coverHint: 'Click to open original', coverEmpty: 'No cover set',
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
            eyebrow: 'Properties', type: 'Type', taxonomy: 'Category', taxonomyEmpty: 'Uncategorized', tags: 'Tags',
            status: 'Status', visibility: 'Visibility', rating: 'Rating',
            createdAt: 'Created', updatedAt: 'Updated', publishedAt: 'Published', rejectionReason: 'Rejection reason: {reason}'
          },
          revision: {
            DRAFT: 'The author is working on a revision (not submitted)', IN_REVIEW: 'A revision is waiting for review', REJECTED: 'The revision was rejected; waiting for the author',
            updatedAt: 'Revision updated {date}', submittedAt: 'Submitted {date}'
          },
          checks: { eyebrow: 'Automatic checks', okTitle: 'Basic checks passed', okDescription: 'Nothing is missing and every file is available; quality and compliance still need a human decision.' },
          risk: {
            EMPTY_SUMMARY: { title: 'No summary', description: 'Lists and share cards will omit an overview.' },
            MISSING_REQUIRED_MEDIA: {
              title: 'Main content missing',
              description: 'Primary media or download resources are missing.',
              byType: {
                VIDEO: 'This video submission has no episodes.',
                MUSIC: 'This music submission has no audio tracks.',
                GALLERY: 'This gallery submission has no images.',
                GAME: 'This game submission has no packages or cloud links.',
                LITERATURE: 'This novel has no chapters.'
              }
            },
            MEDIA_NOT_READY: { title: 'Some files are unavailable', description: 'Some referenced files are still processing, failed, or quarantined.' },
            NO_CHAPTER: { title: 'No chapters', description: 'A novel needs at least one chapter to be approved.' },
            unknownTitle: 'Needs manual confirmation',
            unknownDescription: 'Check code: {code}'
          },
          media: {
            eyebrow: 'Referenced files', empty: 'No referenced assets', fallback: 'Asset #{id}',
            allRoles: 'All', expandAll: 'Show all {count} files', collapse: 'Show fewer', preview: 'Preview image', download: 'Download file',
            deliverablesHeading: 'Releases & downloads',
            visualMediaHeading: 'Cover & showcase media',
            copyCode: 'Copy extraction code',
            copyHash: 'Copy SHA-256 checksum',
            viewDeliverables: 'Inspect files'
          },
          roles: {
            COVER: 'Cover', GALLERY_IMAGE: 'Gallery image', GALLERY_THUMBNAIL: 'Gallery thumbnail', VIDEO: 'Video', POSTER: 'Poster',
            SUBTITLE: 'Subtitle', AUDIO: 'Audio', TRACK_COVER: 'Track cover', LYRICS: 'Lyrics file', GAME_PACKAGE: 'Game file', GAME_MEDIA: 'Game showcase media',
            BODY_IMAGE: 'Body image', ATTACHMENT: 'Attachment', SOURCE: 'Source material', DOWNLOAD: 'Download', PROMOTION: 'Promotional'
          },
          mediaStatus: { UPLOADING: 'Uploading', PROCESSING: 'Processing', READY: 'Available', FAILED: 'Failed', QUARANTINED: 'Quarantined', DELETED: 'Deleted' },
          note: { label: 'Internal review note', hint: 'Recorded with the decision; only the review team can see it' },
          history: {
            eyebrow: 'Review history', empty: 'No review records', reviewerFallback: 'Reviewer #{id}', internal: 'Internal: {note}', revision: 'Revision',
            actions: { APPROVE: 'Approved', REJECT: 'Rejected', REVISE: 'Moderator revision', TAKE_DOWN: 'Taken down', DELETE: 'Deleted' }
          }
        },
        // Moderator revision: correct the live content directly.
        moderatorEditor: {
          info: {
            eyebrow: 'Moderator revision', heading: 'Basics',
            pendingRevisionHint: 'Editing the pending revision in place; live readers keep seeing the published version until approved.',
            title: 'Title', rating: 'Content rating', visibility: 'Visibility', summary: 'Summary', tags: 'Tags', tagsPlaceholder: 'Separate with commas or Enter', tagsLabel: 'Tags'
          },
          cover: {
            eyebrow: 'Cover', heading: 'Work cover', groupLabel: 'Cover',
            none: 'No cover', imageFallback: 'Image #{id}', noImages: 'No cover candidate images',
            candidateCount: '{count} candidate images'
          },
          mediaLibrary: {
            pickAction: 'Choose from library',
            pickShort: 'Library',
            scopeAuthor: 'Author assets ({author})',
            scopeAuthorHint: 'Ready work assets uploaded by the author (read-only selection)',
            scopeSelf: 'My work library',
            scopeSelfHint: 'Proofread subtitles, covers, and patches uploaded by you'
          },
          inspector: {
            submitHeading: 'Revision note & save',
            pendingRevisionBadge: 'Merges into pending revision',
            publishingHeading: 'Visibility & rating',
            classificationHeading: 'Categories & tags',
            selectedTerms: '{count} selected',
            generalCategoryGroup: 'Primary categories',
            addTagAction: 'Add tag',
            tagCount: '{count} / {max}',
            noChangesYet: 'No fields modified yet',
            changedSummary: '{count} areas modified',
            fillNotePrompt: 'Fill revision note',
            fillNoteShort: 'Add note',
            changedFields: {
              title: 'Title',
              summary: 'Summary',
              body: 'Body',
              cover: 'Cover',
              publishing: 'Visibility & rating',
              taxonomy: 'Categories',
              tags: 'Tags',
              media: 'Media & metadata',
              chapters: 'Chapters',
              downloads: 'Download policies'
            },
            blockReasons: {
              missingTitle: 'Enter a work title',
              missingNote: 'Enter a revision note before saving',
              invalidDate: 'Dates must use the YYYY-MM-DD format',
              invalidChapter: 'A modified chapter is missing its title',
              invalidMedia: 'Complete required media titles or files',
              loadingChapter: 'Waiting for chapter content to finish loading'
            }
          },
          downloads: {
            heading: 'Extra downloads',
            literatureHeading: 'Extra downloads & ebook',
            ebookFormat: 'EPUB / TXT full-book export',
            addExtra: 'Upload file',
            emptyExtra: 'No extra files'
          },
          videoEpisodes: {
            heading: 'Video episodes',
            addEpisode: 'Add episode',
            episodeLabel: 'Episode {number}',
            episodeTitle: 'Episode title',
            videoSource: 'Video file',
            uploadVideo: 'Upload video',
            replaceVideo: 'Replace video',
            posterSource: 'Episode poster (optional)',
            uploadPoster: 'Upload poster',
            replacePoster: 'Replace poster',
            clearPoster: 'Clear poster',
            noPoster: 'Inherits main cover',
            subtitlesHeading: 'Subtitle tracks',
            addSubtitle: 'Add subtitle',
            noSubtitles: 'No external subtitles',
            subtitleLanguage: 'Language',
            subtitleLabel: 'Display label (e.g. Bilingual)',
            subtitleFormat: 'Format',
            defaultSubtitle: 'Default on',
            replaceSubtitle: 'Replace',
            removeSubtitle: 'Remove subtitle',
            removeEpisode: 'Remove episode',
            minOneEpisode: 'At least 1 episode must remain'
          },
          musicTracks: {
            heading: 'Audio tracks',
            addTrack: 'Add track',
            trackTitle: 'Track title',
            trackArtist: 'Track artist (blank inherits album artist)',
            audioSource: 'Audio file',
            uploadAudio: 'Upload audio',
            replaceAudio: 'Replace audio',
            trackCover: 'Track cover (optional)',
            uploadCover: 'Upload cover',
            replaceCover: 'Replace cover',
            clearCover: 'Clear cover',
            noCover: 'Inherits album cover',
            lyricsHeading: 'Lyrics',
            uploadLyrics: 'Upload lyrics (.lrc / .txt)',
            replaceLyrics: 'Replace lyrics',
            clearLyrics: 'Remove lyrics',
            noLyrics: 'No lyrics file',
            legacyInlineLyrics: 'Legacy inline text lyrics (upload .lrc to upgrade)',
            lyricsFormat: 'Format',
            offsetMs: 'Timing offset (ms)',
            removeTrack: 'Remove track',
            minOneTrack: 'At least 1 track must remain'
          },
          galleryImages: {
            heading: 'Gallery images',
            addImage: 'Add image',
            replaceImage: 'Replace image',
            removeImage: 'Remove image',
            imageTitle: 'Image title (optional)',
            imageCaption: 'Image caption (optional)',
            minOneImage: 'At least 1 gallery image must remain'
          },
          gameResources: {
            showcaseHeading: 'Showcase media',
            addShowcase: 'Add screenshot / video',
            showcaseLabel: 'Caption (optional)',
            showcaseEmpty: 'No showcase media',
            releasesHeading: 'Releases',
            addRelease: 'Add release',
            versionName: 'Version (e.g. v1.2.0)',
            releaseDate: 'Release date (YYYY-MM-DD)',
            releaseNotes: 'Release notes',
            packagesHeading: 'Direct packages',
            packagesEmpty: 'No packages',
            addPackage: 'Add package',
            packageLabel: 'Package label (e.g. Win64)',
            platform: 'Platform',
            architecture: 'Architecture',
            replacePackage: 'Replace package',
            linksHeading: 'Cloud links',
            linksEmpty: 'No cloud links',
            addLink: 'Add link',
            linkLabel: 'Provider label (e.g. Baidu Drive)',
            linkUrl: 'Share URL (https://...)',
            extractionCode: 'Extraction code (optional)',
            minOneResource: 'At least 1 package or external link must remain'
          },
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
            heading: 'Chapters',
            selectLabel: 'Chapter to revise',
            chapterTitle: 'Chapter title',
            loading: 'Loading chapter content…',
            loadFailed: 'Could not load chapter content',
            modifiedBadge: 'Modified',
            newInRevisionBadge: 'New in revision',
            removedBadge: 'Will remove',
            dirtyCount: '{count} modified',
            removedCount: '{count} to remove',
            removeChapter: 'Remove chapter',
            restoreChapter: 'Undo remove',
            minOneChapterHint: 'At least 1 chapter must remain',
            removedNotice: '"{title}" is marked for removal and will be deleted once saved.'
          },
          body: { eyebrow: 'Body', heading: 'Body', literatureHeading: 'Introduction' },
          note: 'Revision note',
          noteHint: 'Briefly describe changes and reasons (internal only)',
          cancel: 'Cancel',
          save: 'Save revision'
        },
        downloadEditor: {
          batchLabel: 'Batch download policy',
          batchApply: 'Apply to all'
        },
        mediaEditor: {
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
      workspaceTitle: 'Recommendations & Search',
      workspaceDescription: 'Monitor personalized recommendation conversion metrics, curate cold-start onboarding interests, and manage full-text search indexing',
      tabs: {
        metrics: 'Conversion Metrics',
        interests: 'Onboarding Interests',
        searchEngine: 'Search Engine & Index'
      },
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
      title: 'Tags & Synonyms',
      description: 'Manage work tags, synonym merges, and new-user onboarding interest tags.',
      filters: {
        all: 'All Tags',
        withAliases: 'Has Synonyms',
        aliased: 'Merged Aliases',
        onboarding: 'Onboarding'
      },
      searchPlaceholder: 'Search tags or synonyms…',
      total: '{count} tags',
      empty: 'No matching tags',
      usage: '{count} works',
      aliasOf: 'Synonym of {name}',
      aliasCount: '{count} synonyms',
      aliasSeparator: ', ',
      noAliases: 'No synonyms',
      inOnboarding: 'Onboarding option',
      addAlias: 'Add synonym',
      mergeInto: 'Make synonym of…',
      removeAlias: 'Remove synonym',
      aliasRemoved: '"{name}" is no longer a synonym. Works already moved stay where they are.',
      columns: {
        name: 'Tag',
        usage: 'Works',
        status: 'Synonyms',
        actions: 'Actions'
      },
      searchEngine: {
        title: 'Full-text search & synonym engine',
        meiliActive: 'Meilisearch engine active',
        postgresFallback: 'PostgreSQL relevance engine (fallback / local mode)',
        synonymGroups: '{count} active synonym groups',
        indexedDocs: '{count} indexed documents',
        syncNow: 'Sync synonyms & delta',
        fullReindex: 'Full reindex',
        syncedToast: 'Search synonyms and index synchronized'
      },
      candidates: {
        title: 'Suggested Synonyms',
        hint: 'Merging moves existing works to the primary tag and expands site search.',
        empty: 'No suggested synonym pairs awaiting review',
        columns: {
          pair: 'Alias → Suggested Primary Tag',
          reason: 'Match Signal'
        },
        count: '{count} pairs',
        confidence: '{percent}% match',
        sharedWorks: '{count} shared works',
        approve: 'Merge',
        swapAndApprove: 'Swap & merge',
        dismiss: 'Ignore',
        dismissedToast: 'Marked "{first}" and "{second}" as distinct tags',
        reasons: {
          LEXICAL_NORMALIZED: 'Normalized spelling',
          DOMAIN_LEXICON: 'Community lexicon',
          NAME_SIMILARITY: 'High name similarity',
          BILINGUAL_CO_OCCURRENCE: 'Bilingual co-occurrence'
        }
      },
      addAliasDialog: {
        title: 'Add synonym to "{name}"',
        hint: 'Enter an alternate spelling, translation, or abbreviation. New terms are created and bound automatically; existing tags merge their works into "{name}" and expand full-site search.',
        placeholder: 'Enter synonym term (up to 60 characters)',
        confirm: 'Add synonym',
        done: 'Added "{alias}" as a synonym of "{canonical}" ({count} works moved)'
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
      title: 'Work Categories',
      description: 'Maintain the unified category tree under Videos, Music, Literature, Galleries, and Games.',
      mainPartitionBadge: 'Main Channel',
      addChildTerm: 'Add subcategory',
      expandAll: 'Expand all',
      collapseAll: 'Collapse all',
      expandGroup: 'Expand {name}',
      collapseGroup: 'Collapse {name}',
      deleteTerm: 'Delete',
      deleteTermTitle: 'Delete category',
      deleteTermConfirm: 'Delete category “{name}”? Only unused leaf categories can be permanently deleted.',
      termDeleted: 'Deleted category “{name}”',
      typeFilter: 'Content domain',
      allTypes: 'All domains',
      searchPlaceholder: 'Search category name or key…',
      termCountSummary: '{count} categories',
      catalogHint: 'The catalog is managed here. Deactivating a term preserves existing article assignments.',
      dimensionTermCount: '{count} categories',
      loadFailed: 'Could not load the taxonomy catalog',
      saveFailed: 'Could not save the taxonomy catalog',
      editTerm: 'Edit term',
      key: 'Key',
      nameZh: 'Chinese name',
      nameEn: 'English name',
      descriptionField: 'Description',
      icon: 'Category icon',
      position: 'Order',
      active: 'Active',
      inactive: 'Inactive',
      terms: 'Categories',
      addTerm: 'New category',
      noTermsInFilter: 'No categories match the current filter',
      parent: 'Parent term',
      root: 'Top level',
      childTerm: 'Child term',
      columns: { name: 'Category', key: 'Key', parent: 'Parent', position: 'Order', status: 'Status', actions: 'Actions' },
      termCreated: 'Category created',
      termSaved: 'Category saved',
      types: { VIDEO: 'Video', MUSIC: 'Music', LITERATURE: 'Literature', GALLERY: 'Gallery', GAME: 'Game' }
    },
    iconPicker: {
      noneSelected: 'Not set (use default)',
      choose: 'Choose icon',
      collapse: 'Close',
      clear: 'Clear',
      searchPlaceholder: 'Search icons by keyword (e.g. film, music, chat)…',
      empty: 'No matching icons found',
      categoriesLabel: 'Filter icons by category',
      categories: {
        all: 'All',
        media: 'Media',
        creative: 'Art & Visual',
        reading: 'Reading',
        gamingTech: 'Games & Tech',
        community: 'Community',
        badges: 'Badges'
      }
    },
    documentCategories: {
      description: 'Maintain top-level user documentation categories, URL slugs, and display order.',
      searchPlaceholder: 'Search category title or slug…',
      totalCount: '{count} categories',
      docCount: '{count} documents'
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
      deleteConfirm: 'Saved rules are deleted immediately from the system and cannot be undone.',
      createLevel: 'New level',
      editLevel: 'Edit level',
      createTask: 'New task',
      editTask: 'Edit task',
      createSignIn: 'Add check-in day',
      editSignIn: 'Edit check-in day',
      ruleCount: '{count} rules',
      unlimited: 'Unlimited'
    },
    system: {
      title: 'System settings',
      railLabel: 'System settings sidebar',
      subtitle: 'Manage site info, feature modules, user and content policies in one place',
      allSettings: 'All settings',
      reset: 'Reset',
      searchPlaceholder: 'Search settings or fields (e.g. SMTP, rate limit, Epay, OAuth)…',
      searchEmpty: 'No settings or fields matched your search',
      entryCount: '{count} sections',
      categories: {
        site: 'Site & Features',
        userAuth: 'Users & Authentication',
        contentMedia: 'Content & Media',
        communityCommerce: 'Community & Commerce',
        infrastructure: 'Notifications & Infrastructure'
      },
      entries: {
        'user-policy': { title: 'User policy', desc: 'Registration, verification and default account rules' },
        'content-policy': { title: 'Content policy', desc: 'Publishing review, comments and danmaku toggles' },
        'download-policy': { title: 'Download & media policy', desc: 'Login requirement and tiered rate limits (file downloads / online media previews)' },
        'upload-policy': { title: 'Upload settings', desc: 'Global extension allowlist or blocklist and size limits by media category' },
        'community-policy': { title: 'Community policy', desc: 'Posting, review and browsing permissions' },
        'mall-policy': { title: 'Mall policy', desc: 'Mall switch, listing review, points payment and minimum withdrawal' },
        'mall-payment': { title: 'Mall payment', desc: 'Top-up amounts, payment notices and Epay channels' },
        'site-basics': { title: 'Site basics', desc: 'Site identity, branding, filings and copyright' },
        'site-quotes': { title: 'Footer quotes', desc: 'Manage local quotes and optional sources; an empty library stays hidden' },
        'feature-modules': { title: 'Feature modules', desc: 'Control public content module entry points' },
        'storage': { title: 'Storage', desc: 'Uploads, CDN and object storage configuration' },
        'mail': { title: 'Mail', desc: 'SMTP service for verification and notifications' },
        'third-party-login': { title: 'Third-party login', desc: 'Configure QQ OAuth login and account binding' },
        'announcement': { title: 'Announcement', desc: 'Configure the site-wide user announcement' },
        'maintenance': { title: 'Maintenance', desc: 'Configure maintenance mode and notice' }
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
      secretConfigured: 'Encrypted & saved · leave blank to keep',
      secretUnconfigured: 'Not configured',
      imageField: {
        pickLibrary: 'Choose from library',
        upload: 'Upload file',
        replaceUpload: 'Upload new',
        zoom: 'View full size',
        clear: 'Clear',
        empty: 'Not set',
        unavailable: 'Preview unavailable'
      },
      shortcuts: {
        title: 'Related Operations & Site Content',
        subtitle: 'Configure check-in/level rules, content pass plans, decorations, featured picks, and legal documents without code',
        items: {
          growth: { title: 'Levels & Check-in', desc: 'Adjust XP thresholds and daily rewards' },
          passPlans: { title: 'Content Pass Plans', desc: 'Manage VIP and age-rated pass durations & pricing' },
          decorations: { title: 'Decoration Catalog', desc: 'Manage avatar frames and title badges' },
          curation: { title: 'Featured Curation', desc: 'Curate home and channel hero picks' },
          documents: { title: 'Legal & Help Docs', desc: 'Edit About, Terms, Privacy, and guides' }
        }
      },
      sections: {
        site_basic: { title: 'Site basics', desc: 'Site name, logo, ICP filing and copyright' },
        feature_modules: { title: 'Feature modules', desc: 'Toggle content modules; disabled ones are hidden from the public nav' },
        user_policy: { title: 'Users & signup', desc: 'Registration switch, verification and default account policy' },
        content_policy: { title: 'Content & review', desc: 'Publishing review, comments and danmaku toggles' },
        download_policy: { title: 'Download & media policy', desc: 'Login requirement and tiered rate limits for file downloads and online media previews' },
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
          logoUrl: 'Site logo image',
          faviconUrl: 'Browser icon (Favicon)',
          homeHeroUrl: 'Default home hero banner',
          authBannerUrl: 'Sign-in dialog artwork',
          ogImageUrl: 'Default social share image (OG Image)',
          mascotName: 'Mascot assistant name',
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
          search: 'Search',
          mascot: 'Mascot companion',
          checkin: 'Daily check-in',
          contentPass: 'Content passes',
          decorations: 'Profile decorations',
          userTheme: 'Custom user themes',
          messages: 'Private messages'
        },
        user_policy: {
          allowRegistration: 'Allow registration',
          requireEmailVerification: 'Require email verification',
          allowGuestBrowse: 'Allow guest browsing',
          allowChangeUsername: 'Allow username change',
          enableProfileRace: 'Show profile race/persona field',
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
          userPerMinute: 'Downloads · standard per minute',
          userPerHour: 'Downloads · standard per hour',
          passPerMinute: 'Downloads · pass per minute',
          passPerHour: 'Downloads · pass per hour',
          ipPerHour: 'Downloads · per IP per hour',
          previewUserPerMinute: 'Online previews · standard per minute',
          previewUserPerHour: 'Online previews · standard per hour',
          previewPassPerMinute: 'Online previews · pass per minute',
          previewPassPerHour: 'Online previews · pass per hour',
          previewIpPerHour: 'Online previews · per IP per hour',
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
          epayPlatformPublicKey: 'Platform RSA public key'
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
        site_basic: {
          siteName: 'Used in page title suffixes, footer copyright, and the unified text brand across all workspaces when no logo image is set',
          siteUrl: 'Full public root origin (e.g. https://example.com) used for Sitemap, canonical URLs, CORS/WebSocket origins, and default OAuth callbacks',
          slogan: 'Displayed in the home hero subtitle and on the neutral sign-in brand canvas',
          mascotName: 'Custom display name for the site mascot assistant (defaults to SuGuang when blank)',
          logoUrl: 'Upload an image or enter a URL; leave blank to uniformly display your site name as text across all workspaces',
          faviconUrl: 'Browser tab icon (square PNG/ICO/SVG recommended; defaults to /favicon.ico when blank)',
          homeHeroUrl: 'Default home banner image shown when a visitor has not set a personal theme banner (1920×480 recommended)',
          authBannerUrl: 'Left-side artwork on desktop sign-in/register dialogs (renders a themed MD3 brand canvas when blank)',
          ogImageUrl: 'Default preview card image when sharing links on social platforms or chat apps (1200×630 recommended)',
          description: 'Default meta and social card summary (70–160 characters recommended)',
          keywords: 'Separate multiple keywords with commas',
          contactEmail: 'Public support email shown in the footer and maintenance page',
          copyright: 'Custom footer copyright notice (defaults to © Site Name when blank)',
          policeBeian: 'Public security filing number linked automatically to the official verification portal'
        },
        feature_modules: {
          market: 'Synchronized bidirectionally with Community Mall → Enable mall; hiding it also removes merchant and after-sale entries'
        },
        content_policy: {
          sensitiveWords: 'Blocks submissions containing matched terms across works, comments, forum posts, danmaku, product reviews, and account names; separate with newlines, commas, or semicolons'
        },
        download_policy: {
          requireLogin: 'When off, guests can download too (not recommended); rate limits are the core guard against hotlinking and scraping',
          ipPerHour: 'Cross-account: max file downloads per hour from one IP (1 to 1000000), to stop multi-account scraping',
          previewIpPerHour: 'Max online media preview grants (video, audio, subtitles) per hour from one IP; 0 means unlimited across online preview rate limits',
          linkHosts: 'One domain per line; subdomains are allowed automatically. Clear it to restore the built-in list of common cloud drives. Checked only when authors save a game; published links are not affected.'
        },
        community_policy: {
          dailyPostLimit: '0 means unlimited',
          minLevelToPost: '0 allows any level; positive values require users to reach that level before posting new threads'
        },
        mall_policy: {
          mallEnabled: 'Synchronized bidirectionally with Feature Modules → Community mall',
          // Spells out that it does not gate admin powers, so operators are not afraid to turn it off
          requireProductReview: 'When on, submitted products wait in the review queue; when off they go on sale directly. Either way admins can always edit, reject, take down and delete products.',
          minWithdrawAmount: 'A shop cannot request a withdrawal below this amount. Up to two decimals, at most 100000.'
        },
        mall_payment: {
          epayAlipayEnabled: 'Enable only channels activated for your merchant account. Buyers select a channel on this site.', epayWechatEnabled: 'Enable only channels activated for your merchant account. Buyers select a channel on this site.',
          rechargePresetAmounts: 'Enter up to 12 distinct amounts in display order, separated by commas. Use 0.01–50000 CNY and up to two decimal places. Leave blank for custom amounts only.', rechargeNotice: 'Plain text, up to 500 characters. New lines are preserved. Leave blank to hide the notice.',
          epayGateway: 'The epay-compatible gateway URL without a trailing slash; return and notify URLs are built from it by the backend.',
          epayMerchantPrivateKey: 'Signs SHA256WithRSA requests. PEM or Base64, at least 2048 bits. Stored encrypted; leave blank to keep.',
          epayPlatformPublicKey: 'Use the payment platform public key to verify notifications and responses, not the merchant public key.'
        },
        storage_config: {
          mediaUploadProvider: 'Changes apply to new upload sessions only. Existing sessions retain their provider. Credentials are configured through server environment variables.',
          mediaDeliveryMode: 'S3 presigning and the Worker gateway both issue short-lived grants. Deploy the branded Worker gateway before enabling that mode.',
          s3Endpoint: 'Supports Cloudflare R2, MinIO, and S3-compatible OSS/COS endpoints.',
          workerGatewayBaseUrl: 'For example https://cdn.example.com, without an object path.'
        },
        announcement: { maintenanceMode: 'When enabled, only administrators can access the site; visitors and regular members see the maintenance page' },
        oauth_config: {
          qqRedirectUri: 'Leave blank to derive automatically from your configured Site URL'
        },
        user_policy: {
          requireEmailVerification: 'New users must enter a code sent to their email before registering. Turn on and test mail delivery first; while this is on, nobody can register if mail stops working.',
          allowGuestBrowse: 'When off, unauthenticated visitors are prompted to sign in before viewing content lists or details (members-only community)',
          enableProfileRace: 'When off, hides the optional race/persona field on profile settings',
          defaultAvatarUrl: 'Default avatar image shown for newly registered accounts without a custom avatar (shows neutral user icon when blank)'
        },
        mail_config: {
          mailEnabled: 'While off, no mail is sent: password recovery and email changes report that they are unavailable.',
          smtpPort: 'Usual pairs: SSL on 465, STARTTLS on 587.',
          smtpAuth: 'Sign in to the mail server with the username and password below before sending. Public mail services require it; only relays that trust the source address go without.',
          smtpPassword: 'Some providers expect an app password (authorization code) here instead of the account password.',
          subjectPrefix: 'Added before every subject, e.g. [EUFrame].',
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
