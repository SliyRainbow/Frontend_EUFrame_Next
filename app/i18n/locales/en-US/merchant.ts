/**
 * Every string in the merchant workspace (/merchant/**).
 *
 * A namespace of its own rather than a branch of `account`: it is a platform on the
 * same footing as the admin console, with its own layout, navigation and guard.
 * The product page strings used to live under `account.shop.*` and moved here with
 * the page — leaving keys behind in the old namespace sends the next reader looking
 * for a page that is no longer there.
 */
export default {
  merchant: {
    brand: 'Merchant Center',
    common: {
      refresh: 'Refresh',
      totalCount: '{count} total'
    },
    // Suspended = cannot trade, but paid orders still ship and refund requests still need answers; closed = read-only
    suspended: 'The platform has suspended this shop: you cannot add or edit products, reply to reviews or change shop details for now. Orders buyers have already paid for must still ship on time, and refund requests still need your answer. Contact the platform if this is unexpected.',
    closed: 'This shop is closed and read-only: you can no longer ship orders or handle refund requests. Open requests are settled automatically by the system when their deadlines pass. Contact the platform if this is unexpected.',
    nav: {
      breadcrumbLabel: 'Merchant breadcrumb',
      groups: {
        overview: 'Overview',
        operations: 'Operations',
        shop: 'Shop'
      },
      items: {
        dashboard: 'Dashboard',
        orders: 'Orders',
        afterSales: 'Refunds',
        products: 'Products',
        promotions: 'Promotions',
        evaluations: 'Reviews',
        finance: 'Funds',
        settings: 'Shop settings',
        returnHome: 'Back to site'
      }
    },
    dashboard: {
      title: 'Merchant dashboard',
      description: 'Track order fulfilment, pending refund requests, and live shop settlement balances.',
      todo: {
        paid: 'To ship',
        shipped: 'In transit',
        pending_payment: 'Awaiting payment',
        after_sales: 'Pending refunds'
      },
      available: 'Available to withdraw',
      visitShop: 'View storefront',
      quickActionsTitle: 'Quick actions',
      charts: {
        orderStatusTitle: 'Order status breakdown',
        orderStatusTotal: 'Total orders',
        fundsTitle: 'Funds breakdown',
        fundsSubtitle: 'Live settlement and payout ledger balances (¥)',
        fundsUnavailable: 'Funds summary could not be loaded right now.',
        settledSummary: '{orders} settled orders · {points} points credited',
        fundsItems: {
          available: 'Available',
          pending: 'Pending',
          withdrawing: 'Withdrawing',
          withdrawn: 'Withdrawn',
          commission: 'Commission'
        }
      }
    },
    finance: {
      title: 'Funds',
      description: 'Withdraw the money your shop has been settled. The platform pays it out by hand to your payout account.',
      // Suspension or closure does not touch the money: the generic notice says "read-only", which would mislead here
      shopNotice: {
        suspended: 'The platform has suspended this shop, but your funds are unaffected: completed orders still settle, and you can still withdraw what has been settled.',
        closed: 'This shop is closed, but your funds are unaffected: completed orders still settle, and you can still withdraw what has been settled.'
      },
      rule: 'An order settles to your shop 7 days after the buyer confirms receipt, as long as no refund request is open: balance and online payments are credited as withdrawable after commission; points payments carry no commission and the points are already in your wallet, not in what you can withdraw.',
      money: '¥{amount}',
      points: '{points} points',
      method: { alipay: 'Alipay', bank_card: 'Bank card' },
      accountLine: '{method} {mask}',
      accountLineWithBank: '{method} · {bank} {mask}',
      loadFailed: 'Could not load your funds',
      retry: 'Retry',
      overview: {
        title: 'Funds overview',
        available: 'Available to withdraw',
        withdrawing: 'Being withdrawn',
        withdrawn: 'Withdrawn',
        pending: 'Not yet settled',
        pendingPoints: 'plus {points} points',
        settledNet: 'Total settled to you',
        settledCommission: 'Total commission',
        settledPoints: 'Total points credited to you',
        settledOrders: 'Settled orders',
        settledOrdersValue: '{count}'
      },
      apply: 'Withdraw',
      // Why "Withdraw" is disabled — one line per withdrawalBlocker value in the model
      blocker: {
        accountMissing: 'You have not set a payout account, so the platform does not know where to send the money.',
        pendingExists: 'A withdrawal is already waiting for the platform. You can request another once it is done.',
        belowMinimum: 'What you can withdraw is still below the minimum of {min}.'
      },
      goToAccount: 'Set it up',
      account: {
        title: 'Payout account',
        hint: 'The platform pays out to this account by hand.',
        empty: 'No payout account yet.',
        set: 'Set up',
        edit: 'Change',
        method: 'Method',
        holderName: 'Account holder',
        accountNo: 'Account',
        bankName: 'Bank'
      },
      accountForm: {
        createTitle: 'Set up payout account',
        editTitle: 'Change payout account',
        method: 'Payout method',
        methodHint: {
          alipay: 'Enter the real name verified on Alipay and the Alipay account (phone number or email).',
          bank_card: 'Enter the cardholder name, card number and bank branch.'
        },
        holderName: { alipay: 'Alipay real name', bank_card: 'Cardholder name' },
        accountNo: { alipay: 'Alipay account (phone or email)', bank_card: 'Card number' },
        bankName: 'Bank branch (e.g. China Merchants Bank, Hangzhou Branch)',
        bankRequired: 'A bank card needs its bank branch.',
        currentPassword: 'Current login password',
        currentPasswordPlaceholder: 'Enter your current login password to confirm',
        reenter: 'For your security, enter the full account holder and account again when changing it.',
        notice: 'The full account number is not shown again after saving. Changing it does not affect withdrawals already requested — they still go to the account used at the time.',
        save: 'Save',
        saving: 'Saving…',
        saved: 'Payout account saved'
      },
      withdraw: {
        title: 'Request a withdrawal',
        to: 'Pay to',
        holder: 'Holder {name}',
        available: 'Available',
        minimum: 'Minimum per withdrawal',
        amount: 'Amount',
        all: 'Withdraw all',
        // One line per withdrawalAmountProblem value in the model
        problem: {
          invalid: 'Enter an amount above 0 with at most two decimals.',
          belowMinimum: 'A withdrawal cannot be less than {min}.',
          exceedsAvailable: 'This is more than the {available} you can withdraw.'
        },
        hint: 'Once submitted, the platform pays it out by hand to the account above. You can cancel it until the platform starts paying.',
        submit: 'Request',
        submitting: 'Submitting…',
        submitted: 'Withdrawal requested. Waiting for the platform to pay out'
      },
      records: {
        label: 'Funds records',
        withdrawals: 'Withdrawals',
        settlements: 'Settlements',
        loadFailed: 'Could not load the records'
      },
      withdrawals: {
        empty: 'No withdrawals yet.',
        status: {
          requested: 'Queued',
          processing: 'Paying out',
          paid: 'Paid',
          rejected: 'Rejected',
          cancelled: 'Cancelled'
        },
        to: 'To {account}',
        moments: {
          requested: 'Requested {time}',
          processing: 'Payout started {time}',
          paid: 'Paid {time}',
          rejected: 'Rejected {time}',
          cancelled: 'Cancelled {time}'
        },
        reference: 'Payment reference: {reference}',
        rejectReason: 'Reason: {reason}',
        returned: 'The money is back in your withdrawable funds.',
        queued: 'Waiting for the platform to pay out. You can cancel it until the platform starts paying.',
        processing: 'The platform is paying this out, so it can no longer be cancelled.',
        cancel: {
          action: 'Cancel',
          title: 'Cancel withdrawal',
          hint: 'Cancel this withdrawal of {amount}? The money goes back to your withdrawable funds and you can request again later.',
          confirm: 'Yes, cancel it',
          done: 'Withdrawal cancelled'
        }
      },
      settlements: {
        empty: 'No settlements yet. An order settles 7 days after the buyer confirms receipt, as long as no refund request is open.',
        orderUnknown: 'Order (number missing)',
        gross: 'Sale {amount}',
        shipping: 'incl. shipping {amount} (no commission)',
        commission: '{rate} · {amount}',
        commissionLabel: 'Commission',
        rate: 'Commission {percent}%',
        net: 'You get',
        settledAt: 'Settled {time}'
      }
    },
    orders: {
      title: 'Orders',
      description: 'Review your shop orders and record shipments.',
      empty: 'No orders yet.',
      points: 'points',
      buyer: 'Buyer',
      buyerUnknown: '(account deleted)',
      receiver: 'Ship to',
      tracking: 'Tracking',
      createdAt: 'Placed',
      viewDetail: 'View order',
      itemCount: '{count} items',
      noShipment: 'No delivery record',
      freightIncluded: 'Incl. ¥{amount} shipping',
      pointsFreightIncluded: 'Incl. {points} pts shipping',
      shipmentMissing: 'Legacy imported order without shipping address snapshot',
      ship: 'Ship',
      status: {
        all: 'All',
        pending_payment: 'Awaiting payment',
        paid: 'To ship',
        shipped: 'Shipped',
        fulfilled: 'Completed',
        cancelled: 'Cancelled',
        refunded: 'Refunded'
      },
      afterSalePending: 'The buyer asked for a refund, so this order cannot ship yet. Handle the refund request first.',
      shipDialog: {
        title: 'Record shipment',
        hint: 'Enter the carrier and tracking number so the buyer can follow the parcel. Both are required — a tracking number alone does not say where to look it up.',
        carrier: 'Carrier',
        trackingNo: 'Tracking number',
        note: 'Shipping note (optional)',
        confirm: 'Confirm shipment'
      }
    },
    orderDetail: {
      title: 'Order detail',
      drawerSubtitle: 'Review items, shipping address, and activity timeline',
      closeDrawer: 'Close order detail',
      openFullPage: 'Open full page',
      back: 'Back to orders',
      buyerInfo: 'Buyer & payment',
      lines: 'Items',
      total: 'Total',
      shipment: 'Delivery',
      address: 'Address',
      postalCode: 'Postal code',
      shipNote: 'Shipping note',
      timeline: 'Order activity',
      paymentMethod: 'Payment method',
      paymentMethodValue: { points: 'Points', balance: 'Balance', cash: 'Online payment' },
      afterSales: 'Refund requests',
      afterSaleHold: 'The buyer asked for a refund. Handle the request before shipping.',
      handleAfterSale: 'Handle request',
      viewAfterSale: 'View request'
    },
    afterSales: {
      title: 'Refunds',
      description: 'Every refund and return request from your buyers. Answer within 48 hours — no answer by then counts as agreeing.',
      filters: { requested: 'To answer', return_shipped: 'To receive', all: 'All' },
      filterWithCount: '{label} ({count})',
      empty: {
        requested: 'No requests are waiting for your answer.',
        return_shipped: 'No returns are waiting for you to receive them.',
        all: 'No refund requests yet.'
      },
      status: {
        requested: 'To answer',
        rejected: 'Declined',
        escalated: 'Platform reviewing',
        awaiting_return: 'Awaiting return',
        return_shipped: 'To receive',
        refunding: 'Refunding',
        refunded: 'Refunded',
        withdrawn: 'Withdrawn by buyer',
        closed: 'Closed'
      },
      statusHint: {
        requested: 'The buyer asked for a refund and is waiting for your answer.',
        rejected: 'You declined this request.',
        escalated: 'The buyer asked the platform to step in. Waiting for its decision; you can no longer change your answer.',
        awaiting_return: 'You agreed to the return. Waiting for the buyer to send the item back.',
        return_shipped: 'The buyer sent the item back. Confirm once it arrives and you have checked it.',
        refunding: 'The refund is on its way back to the buyer.',
        refunded: 'The buyer has been refunded the way they paid.',
        withdrawn: 'The buyer withdrew this request.',
        closed: 'This request is closed.'
      },
      deadline: {
        requested: 'Answer by {due}; no answer by then counts as agreeing.',
        rejected: 'The buyer can ask the platform to step in until {due}.',
        awaiting_return: 'The buyer must send it back by {due}, or the request closes.',
        return_shipped: 'Confirm by {due}; after that it counts as received and the buyer is refunded automatically.'
      },
      refundRoute: {
        points: 'Back to the buyer\'s points account',
        balance: 'Back to the buyer\'s balance',
        cash: 'Back to the account the buyer paid with'
      },
      refundSummary: '{value} ({route})',
      orderLabel: 'Order',
      order: 'Order {no}',
      open: 'Handle',
      view: 'View',
      detailTitle: 'Request detail',
      back: 'Back to requests',
      refundTitle: 'Refund to the buyer',
      buyerReason: 'Buyer\'s reason',
      reasonLine: 'Buyer\'s reason: {reason}',
      returnTo: {
        title: 'The buyer ships it to',
        hint: 'Your return address at the time you agreed. Changing the return address later does not affect this.'
      },
      returnShipment: { title: 'The buyer\'s return shipment', tracking: 'Tracking', shippedAt: 'Sent at' },
      approve: {
        action: 'Agree',
        title: 'Agree to this request',
        refundOnly: 'Agreeing refunds the buyer right away, the way they paid: {refund}. Points and balance go back immediately; online payments are returned by the payment provider and may take a little while. This cannot be undone.',
        returnAndRefund: 'Agreeing shows the buyer your return address so they can send the item back; the refund happens only after you confirm it arrived. Make sure the return address in shop settings is right.',
        confirm: 'Agree',
        done: 'Request agreed'
      },
      reject: {
        action: 'Decline',
        title: 'Decline this request',
        note: 'Reason',
        placeholder: 'Explain why you cannot refund — the buyer will see this',
        hint: 'The buyer sees your reason. If they disagree, they can ask the platform to step in within 7 days and the platform decides.',
        evidenceLabel: 'Counter-evidence photos (optional)',
        evidenceHint: 'Attach private photos such as packing or item condition (up to {max} JPEG, PNG, or WebP images, max {maxMb} MB each). Only visible to the buyer, seller, and platform.',
        confirm: 'Decline',
        done: 'Request declined'
      },
      receive: {
        action: 'Confirm return received',
        title: 'Confirm the return arrived',
        hint: 'Confirming refunds the buyer right away, the way they paid: {refund}. This cannot be undone — check the returned item first.',
        confirm: 'Confirm and refund',
        done: 'Return confirmed'
      },
      addressMissing: 'You have not set a return address, so the buyer would not know where to send the item. Add a return address first, then agree to the return.',
      goToSettings: 'Set return address'
    },
    settings: {
      title: 'Shop settings',
      description: 'Your shop name, summary and avatar are shown to buyers. Commission tier and shop status are set by the platform and cannot be changed here.',
      status: 'Shop status',
      statusValue: {
        active: 'Active',
        suspended: 'Suspended',
        closed: 'Closed'
      },
      tier: 'Commission tier',
      displayName: 'Shop name',
      summary: 'Shop summary',
      avatar: {
        title: 'Shop avatar',
        hint: 'Shown on products, carts and orders. Without one, your personal avatar is used.',
        upload: 'Upload avatar',
        change: 'Change avatar',
        reset: 'Use default',
        uploading: 'Uploading…',
        cropTitle: 'Crop shop avatar',
        unsaved: 'Save to apply the new avatar',
        uploadFailed: 'Avatar upload failed. Please try again later.'
      },
      saving: 'Saving…',
      saved: 'Shop details updated',
      shipping: {
        title: 'Shipping',
        hint: 'Charged per order, not per item. Orders paid with money (wallet or online) pay the cash fee; orders paid with points pay the points fee. An order whose goods (after spend-and-save) reach the threshold ships free. Set both fees to 0 for free shipping. Changes do not affect orders already placed.',
        feeAmount: 'Cash fee (¥)',
        feePoints: 'Points fee',
        freeOverAmount: 'Free over (¥, optional)',
        freeOverPoints: 'Free over (points, optional)',
        errors: {
          feeAmount: 'Enter 0 to 999.99 with at most two decimals',
          feePoints: 'Enter a whole number from 0 to 1000000',
          freeOverAmount: 'Enter more than 0 and at most 1000000 with two decimals at most, or leave it empty',
          freeOverPoints: 'Enter a whole number from 1 to 100000000, or leave it empty'
        },
        preview: 'Buyers see: {label}',
        save: 'Save shipping',
        saving: 'Saving…',
        saved: 'Shipping saved',
        readOnly: 'Shipping cannot be changed while the shop is suspended or closed.',
        loadFailed: 'Could not load the shipping settings'
      },
      returnAddress: {
        title: 'Return address',
        hint: 'When you agree to a return, the buyer sends the item to this address. Changing it does not affect returns you already agreed to — they keep the address from that moment.',
        empty: 'No return address yet. Without one you cannot agree to return-and-refund requests.',
        receiverName: 'Recipient',
        receiverPhone: 'Phone',
        province: 'Province',
        city: 'City',
        district: 'District (optional)',
        detail: 'Street address',
        postalCode: 'Postal code (optional)',
        save: 'Save return address',
        saving: 'Saving…',
        saved: 'Return address saved',
        readOnly: 'This shop is closed; the return address can no longer be changed.',
        loadFailed: 'Could not load the return address'
      }
    },
    promotions: {
      title: 'Promotions',
      description: 'Spend-and-save is set per shop; timed or ongoing discounts are set per product. The shop bears both; buyers see the same prices on the product page, in the cart and at checkout as they are charged.',
      readOnly: 'Promotions cannot be changed while the shop is suspended or closed.',
      status: {
        upcoming: 'Upcoming',
        running: 'Running',
        ended: 'Ended'
      },
      spendDiscount: {
        title: 'Spend & save',
        hint: 'Take money off an order whose goods reach a threshold; the highest tier reached applies. Money payments only — orders paid with points get nothing off. Thresholds count product-discount prices, and free shipping counts the amount after this discount.',
        threshold: 'Spend (¥)',
        discount: 'Save (¥)',
        addTier: 'Add a tier (up to {max})',
        removeTier: 'Remove this tier',
        startsAt: 'Starts (optional)',
        endsAt: 'Ends (optional)',
        preview: 'Buyers see: {label}',
        save: 'Save offer',
        withdraw: 'Withdraw offer',
        withdrawConfirmTitle: 'Withdraw spend-and-save offer?',
        withdrawConfirmMessage: 'Buyers will immediately stop seeing or receiving this spend-and-save discount on new orders.',
        saved: 'Spend-and-save saved',
        withdrawn: 'Spend-and-save withdrawn',
        loadFailed: 'Could not load the spend-and-save offer',
        errors: {
          tiers: 'Add 1 to {max} tiers',
          threshold: 'Thresholds must be above 0 and at most 1000000, with two decimals at most',
          discount: 'Discounts must be above 0 with two decimals at most',
          discountTooLarge: 'Each discount must be less than its threshold',
          duplicateThreshold: 'Each threshold can appear only once',
          notIncreasing: 'A higher threshold must take more off',
          window: 'The end must be after the start',
          alreadyOver: 'The end time has already passed'
        }
      },
      productDiscount: {
        title: 'Product discount',
        hint: 'The discount applies to every variant, in both money and points. Regular prices remain available when editing the product. Timed promotions last up to {days} days; ongoing promotions have no scheduled end and can be cancelled at any time.',
        whereToSet: 'Choose “Product discount” on the Products page to set a timed or ongoing promotion.',
        name: 'Promotion name (optional)',
        ongoing: 'Ongoing, with no scheduled end',
        goToProducts: 'Go to products',
        tenths: 'Price as tenths (8.5 = 15% off)',
        tenthsSuffix: '/10',
        startsAt: 'Starts',
        endsAt: 'Ends',
        save: 'Save discount',
        end: 'End now',
        saved: 'Product discount saved',
        ended: 'Product discount ended',
        loadFailed: 'Could not load the product discount',
        errors: {
          name: 'Promotion names must be 60 characters or fewer',
          rate: 'Enter 1 to 9.9 with at most one decimal (e.g. 8.5)',
          window: 'Enter a valid start time; timed promotions must end after they start',
          tooLong: 'Timed promotions last up to {days} days; select ongoing for a promotion without an end date',
          alreadyOver: 'The end time has already passed'
        }
      }
    },
    products: {
      descriptionHint: 'Use headings, lists, links and up to 60 images. Description images are separate from the product gallery.',
      descriptionUploadPending: 'Wait for media uploads to finish or remove failed tasks before saving.',
      descriptionTooLong: 'The description is too long. Shorten it before saving.',
      title: 'My products',
      description: 'Create products, configure variants and stock, and decide when to list them.',
      create: 'New product',
      productDiscount: 'Product discount',
      createTitle: 'New product',
      editTitle: 'Edit product',
      editProduct: 'Edit product',
      edit: 'Edit',
      viewInMarket: 'View in shop',
      empty: 'No products yet. Create your first one.',
      skus: 'Variants',
      skuCount: 'Variants ({count})',
      totalStock: 'Total stock {count}',
      attrCount: '{count} specs',
      listColumns: {
        price: 'Price',
        stock: 'Stock',
        multiVariants: '{count} variants',
        priceRange: '{min} – {max}'
      },
      skuInactive: 'Disabled',
      noSku: 'No variants yet. Add one before listing.',
      addSku: 'Add variant',
      addSkuTitle: 'Add variant',
      editSkuTitle: 'Edit variant',
      deleteSku: 'Delete',
      activateSku: 'Enable',
      deactivateSku: 'Disable',
      submit: 'List',
      delist: 'Unlist',
      money: '¥{amount}',
      points: '{points} points',
      // When both prices exist the buyer picks one; they are not added together
      priceSeparator: ' or ',
      stock: 'Stock {count}',
      unlimitedStock: 'Unlimited',
      decisionNote: 'Platform decision: {note}',
      status: {
        all: 'All',
        draft: 'Draft',
        in_review: 'Under review',
        listed: 'On sale',
        rejected: 'Rejected',
        delisted: 'Unlisted',
        suspended: 'Taken down'
      },
      delete: {
        action: 'Delete',
        title: 'Delete product permanently',
        confirmHint: 'Permanently delete “{title}”? The product and its variants cannot be recovered, while completed order snapshots remain intact.',
        confirm: 'Delete permanently',
        deleted: 'Product permanently deleted'
      },
      quickSku: {
        action: 'Price / Stock',
        title: 'Quickly adjust price and stock',
        hint: 'Updating variant prices or restocking an on-sale product takes effect immediately without triggering content re-review.',
        saved: 'Variant price and stock updated'
      },
      editor: {
        backToList: 'Back to products',
        createSubtitle: 'Configure main images, single or multi-variant pricing and stock, then save as a draft or list in one step.',
        editSubtitle: 'Manage main images, variants, specifications, and rich description in one workspace.',
        listedReviewNotice: 'Product review is enabled: updating variant prices or stock alone keeps this item on sale, whereas changing the title, images, showcase video, category, specs, or description submits it for re-review.',
        sections: {
          basicAndMedia: 'Basic info & main images',
          basicAndMediaHint: 'Set the product title, category, and gallery (including an optional showcase video). The first image serves as the cover.',
          pricingAndSkus: 'Pricing, variants & stock',
          pricingAndSkusHint: 'Use Single variant for standard items, or switch to Multiple variants to manage styles in one table.',
          detailsAndSpecs: 'Specifications & rich description',
          detailsAndSpecsHint: 'Add structured specification rows and rich product details.'
        },
        gallery: {
          title: 'Main images',
          hint: 'Up to {max} images and 1 showcase video. Drop files or choose from My Files; the first image serves as the cover and the video leads the product stage.',
          coverBadge: 'Cover',
          uploadLocal: 'Add images',
          uploadingCount: 'Uploading ({count})…',
          pickFromLibrary: 'From My Files',
          imageRulePrefix: 'Images: ',
          videoRulePrefix: 'Video: ',
          setAsCover: 'Set as cover',
          moveLeft: 'Move earlier',
          moveRight: 'Move later',
          remove: 'Remove image',
          uploadFailed: 'Image upload failed. Check the file format and size and try again.'
        },
        video: {
          optionalBadge: 'Optional',
          tileBadge: 'Video',
          configuredBadge: 'Video added',
          previewTitle: 'Preview showcase video',
          uploadLocal: 'Add video',
          replaceUploadShort: 'Upload',
          pickShort: 'My Files',
          pickFromLibrary: 'From My Files',
          remove: 'Remove video',
          cancelUpload: 'Cancel',
          uploadFailed: 'Video upload failed. Check the file format and size and try again.'
        },
        skuImage: {
          add: 'Image',
          change: 'Change',
          dialogTitle: 'Set variant image',
          dialogHint: 'Shown when buyers select this variant; falls back to the main cover image when empty.',
          uploadLocal: 'Upload image',
          pickFromLibrary: 'Choose from My Files',
          selectGalleryImage: 'Use product image {index} as the variant image',
          pickFromGallery: 'Pick from main images',
          clear: 'Clear variant image'
        },
        variants: {
          singleMode: 'Single variant',
          singleModeDesc: 'Unified price & stock',
          multipleMode: 'Multiple variants',
          multipleModeDesc: 'Price & stock per option',
          defaultSingleName: 'Default',
          singleSkuNameLabel: 'Option label (optional)',
          singleSkuNameHint: 'Defaults to “Default”, or enter a label such as “Standard”.',
          batchTitle: 'Batch fill',
          batchPriceAmount: 'Cash price',
          batchPricePoints: 'Points price',
          batchStock: 'Stock',
          batchApply: 'Apply to all',
          addVariant: 'Add variant row',
          activeLabel: 'Active',
          inactiveLabel: 'Paused',
          duplicateCodeError: 'Duplicate variant code “{code}”. Codes must be unique within a product.',
          originalAmountError: 'Compare-at price requires a cash price and must not be lower than the cash price.',
          incompleteHint: 'Enter a title and at least one active variant with a valid price (cash or points) and stock before listing.'
        },
        actions: {
          saveDraft: 'Save draft',
          saveChanges: 'Save changes',
          submitListing: 'List now',
          submitForReview: 'Submit for review',
          saving: 'Saving…',
          draftSaved: 'Product draft saved',
          changesSaved: 'Product changes saved',
          listedSuccess: 'Product listed for sale',
          submittedForReview: 'Product submitted for review'
        }
      },
      media: {
        images: 'Gallery',
        imagesHint: 'The first image is what buyers see on the product page. Up to 20, reorderable.',
        imageUrl: 'Image {index} URL',
        addImage: 'Add image',
        attributes: 'Specifications',
        attributesHint: 'Material, size, finish and the like — shown as a spec table on the product page. Up to 30 rows.',
        attributeName: 'Name',
        attributeValue: 'Value',
        addAttribute: 'Add specification',
        moveUp: 'Move up',
        moveDown: 'Move down',
        remove: 'Remove'
      },
      fields: {
        title: 'Title',
        subtitle: 'Subtitle',
        description: 'Details',
        coverUrl: 'Cover image URL',
        skuName: 'Variant name',
        skuCode: 'Variant code',
        skuCodeHint: 'Optional. If set it must be unique within this product.',
        priceHint: 'Set a cash price, a points price, or both. Whichever you set becomes an accepted payment method.',
        priceAmount: 'Cash price',
        pricePoints: 'Points price',
        originalAmount: 'Compare-at price',
        originalAmountHint: 'Optional, shown as a discount. Must not be below the cash price.',
        skuImage: 'Variant image URL',
        skuImageHint: 'Optional. Shown when the buyer picks this variant; falls back to the product cover when empty.',
        stockQuantity: 'Stock',
        category: 'Category'
      },
      category: {
        none: 'No category',
        hint: 'Buyers browsing the shop by category will find it there.',
        loading: 'Loading categories…',
        retired: 'The previous category has been retired. Please pick another one.',
        loadFailed: 'Categories could not be loaded; saving keeps the current category'
      }
    },
    evaluations: {
      title: 'Reviews',
      description: 'See what buyers say about your products and reply. Replies appear publicly under the review on the product page.',
      filters: { all: 'All', unreplied: 'Awaiting reply', replied: 'Replied' },
      empty: {
        all: 'No reviews yet.',
        unreplied: 'No reviews are waiting for a reply.',
        replied: 'You have not replied to any reviews yet.'
      },
      reply: 'Reply',
      replyLabel: 'Your reply',
      submitReply: 'Post reply',
      // A review takes one reply, and the server does not allow edits either
      finalHint: 'Replies cannot be edited once posted',
      replied: 'Reply posted'
    }
  }
}
