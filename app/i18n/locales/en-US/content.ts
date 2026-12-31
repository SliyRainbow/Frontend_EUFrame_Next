/**
 * Content page messages: home hero, channel pages, video detail.
 * Mirror of [zh-CN/content](../zh-CN/content.ts).
 */
export default {
  contentAccess: { membersOnly: 'Sign in to read this work. It is available to registered members.', login: 'Sign in to read' },
  galleryCarousel: { select: 'Switch to {title}', previous: 'Previous gallery', next: 'Next gallery' },
  videoCarousel: { likes: '{count} likes', label: 'Featured videos', carousel: 'carousel', watch: 'Watch video', selectLabel: 'Choose a featured video', select: 'Switch to {title}', previous: 'Previous featured video', next: 'Next featured video' },
  contentDiscovery: {
    allCategories: 'All categories', browseCatalogue: 'Browse the full catalogue',
    recommendationEnd: 'No more content left — try exploring something else~',
    emptyRecommendations: 'No matching recommendations right now. Try switching categories or sort order.',
    shuffle: 'Shuffle', refresh: 'Refresh',
    recommended: 'Recommended', loadFailed: 'Could not load content. Please try again.', empty: 'No works to display yet',
    all: 'All', latest: 'Latest', trending: 'Popular', ordering: 'Content order', categories: 'Choose a category',
    titles: { VIDEO: 'Explore videos', MUSIC: 'Explore music', LITERATURE: 'Explore literature', GAME: 'Explore games', GALLERY: 'Explore galleries' },
    descriptions: { VIDEO: 'Browse videos and films from the community', MUSIC: 'Find music and albums you enjoy', LITERATURE: 'Discover stories, short works and novels', GAME: 'Find your next game to play', GALLERY: 'Browse galleries and visual works from the community' }
  },
  musicCarousel: { listen: 'Listen to music', label: 'Featured popular music', carousel: 'carousel', previous: 'Previous music recommendation', next: 'Next music recommendation', select: 'Switch to {title}' },
  home: {
    heroTitle: 'EUFRAME NEXT',
    heroSubtitle: 'CONNECT TO THE WORLD OF LOVE',
    recommended: 'For you',
    latest: 'Latest',
    refresh: 'Shuffle',
    manageRecommendations: 'Recommendation settings',
    following: 'Following',
    loadFailed: 'Content could not be loaded. Please try again.',
    loadMoreFailed: 'More content could not be loaded',
    retry: 'Try again',
    filters: {
      video: 'Video',
      music: 'Music',
      games: 'Games',
      gallery: 'Gallery'
    },
    types: {
      video: 'Video',
      music: 'Music',
      gallery: 'Gallery',
      game: 'Game resource',
      literature: 'Literature'
    },
    inserts: {
      todayMusic: 'Today in Music',
      musicTrackOne: 'Summer Breeze',
      musicTrackTwo: 'Starry Roaming',
      trending: 'Trending Now',
      trendingOne: 'Top video today',
      trendingTwo: 'Rising songs'
    },
    cardTitle: 'Content card',
    cardMeta: 'User_1 · 3 days ago'
  },
  // Home "Following" channel: a Bilibili-style timeline of works and community posts
  feed: {
    following: {
      railStartLabel: 'Following list',
      sidebarLabel: 'Suggested creators',
      filter: { label: 'Activity type', ALL: 'All', CONTENT: 'Works', FORUM_TOPIC: 'Posts' },
      action: {
        VIDEO: 'uploaded a video',
        MUSIC: 'released music',
        LITERATURE: 'published a story',
        GALLERY: 'posted a gallery',
        GAME: 'released a game',
        FORUM_TOPIC: 'started a topic'
      },
      footer: {
        share: 'Share',
        comment: 'Comment',
        like: 'Like',
        favorite: 'Save',
        shareCopied: 'Link copied'
      },
      menu: { label: 'More actions', unfollow: 'Unfollow', copyLink: 'Copy link' },
      unfollowed: 'Unfollowed {name}',
      restricted: {
        REPLY: 'Reply to read this post',
        VIP: 'Active pass required to read this post',
        other: 'Open the post to read it'
      },
      signIn: {
        message: 'Sign in to see new works and posts from the people you follow',
        action: 'Sign in'
      },
      empty: {
        none: 'You are not following anyone yet',
        quiet: 'Nothing new from the people you follow',
        filtered: 'Nothing of this kind yet',
        author: '{name} has nothing new yet'
      },
      suggest: {
        title: 'Suggested creators',
        subtitle: 'Active recently',
        creatorStats: '{works} works · {likes} likes',
        follow: 'Follow',
        followAria: 'Follow {name}',
        none: 'No creators to suggest right now'
      },
      authors: {
        title: 'Following',
        count: '{count} in total',
        all: 'All updates',
        only: 'Show only updates from {name}',
        loadMore: 'Load more'
      },
      scope: {
        title: 'Only {name}',
        profile: 'View profile',
        clear: 'Show everyone'
      },
      viewer: {
        following: 'Following',
        followers: 'Followers',
        works: 'Works'
      }
    }
  },
  pages: {
    paymentChannel: { choosePerOrder: 'Choose a payment channel for each order in the order center after checkout.', label: 'Online payment channel', loading: 'Loading payment channels…', unavailable: 'Online payments are currently unavailable', alipay: 'Alipay', wechat: 'WeChat Pay', continue: 'Continue to payment' },
    common: {
      empty: 'No content to display yet'
    },
    video:      { title: 'Video',       description: 'A world of moving images, waiting to be discovered', sections: { featured: 'Featured', subtext: 'Editor\'s Pick · Updated Daily' } },
    gallery:    { title: 'Gallery',     description: 'A picture says more than words, share what you see', shelves: { popular: { title: 'Featured Gallery', subtitle: 'Curated visual art and community favorites', viewWork: 'Browse gallery', previous: 'Previous galleries', next: 'Next galleries', empty: 'No featured galleries yet' }, trending: { title: 'Trending Art', subtitle: 'Discover the most popular illustrations and collections' } }, sections: { allGenres: 'All', explore: 'Explore Galleries', exploreSubtext: 'Browse all image collections and art created by the community' } },
    music:      { title: 'Music', description: 'Sounds across genres, every note resonates', emptyAll: 'No music has been published yet', fallback: { artist: 'Unknown artist', single: 'Single', untitled: 'Untitled track' }, collections: { back: 'Back to Music', navigation: 'Music list categories', loadFailed: 'The music list could not be loaded. Please try again.', loadMoreFailed: 'More music could not be loaded', retry: 'Try again', popular: { tab: 'Popular', title: 'Popular Music', description: 'The music getting the most community attention', empty: 'No popular music yet' }, latest: { tab: 'Latest', title: 'Latest Music', description: 'Freshly published tracks and releases', empty: 'No recent music yet' } } },
    games:      { title: 'Games',       description: 'Discover great games and share your highlights', shelves: { popular: { title: 'Featured Games', subtitle: 'Games drawing the most community attention right now', ranking: 'Popular chart', featuredLabel: 'Editor\'s picks', viewsLabel: 'views', likesLabel: 'likes', publisherLabel: 'Publisher', engineLabel: 'Engine', carousel: 'carousel', viewGame: 'Explore game', otherSelections: 'More featured games', previous: 'Previous game', next: 'Next game', selectGame: 'Switch to {title}', empty: 'No popular games yet', error: 'Popular games could not be loaded' } }, sections: { latest: 'Recently added', latestSubtext: 'Recently published and collected game resources', loadFailed: 'The game list could not be loaded. Please try again.', retry: 'Try again', empty: 'No games have been published yet' } },
    literature: { title: 'Literature',  description: 'From short stories to long sagas, dive into reading', readingMinutes: '{count} min', readingHours: '{count} hr', metrics: { words: 'Length', readingTime: 'Reading time', views: 'Reads', likes: 'Likes' }, shelves: { popular: { title: 'Popular Reads', subtitle: 'Choose your next read from covers, excerpts, and reader interest', ranking: 'Reader chart', covers: 'Book covers', carousel: 'carousel', viewWork: 'Read work', previous: 'Previous work', next: 'Next work', selectBook: 'Switch to {title}', empty: 'No popular literature yet', error: 'Popular literature could not be loaded' } }, sections: { latest: 'Latest works', latestSubtext: 'Freshly published stories, short works, and long reads', loadFailed: 'The literature list could not be loaded. Please try again.', retry: 'Try again', empty: 'No literature has been published yet' } },
    community:  { title: 'Discussions', description: 'Speak your mind here' },
    market: {
      home: {
        discovery: 'Explore the shop', arrivals: 'Recently listed',
        viewProduct: 'View product', previous: 'Previous arrival', next: 'Next arrival',
        promotions: 'Current offers', promotionHint: 'Find a little something you love', promotionsFailed: 'Offers are temporarily unavailable', originalPrice: 'Price before the offer',
        shortcuts: 'Shopping shortcuts', orders: 'My orders', cart: 'Cart', browse: 'Explore the shop', categories: 'Product categories', sort: 'Sort'
      },
      shop: {
        notFound: 'This shop does not exist or is not currently open.', draftTooLong: 'Shorten your draft before adding product information.',
        title: 'Shop', contact: 'Contact', visit: 'Visit shop', search: 'Search this shop', searchButton: 'Search',
        loadFailed: 'Could not load this shop. It may no longer be open.', contactFailed: 'Shop support is unavailable. Please try again.',
        serviceTitle: '{name} · Shop support', receivedBy: 'Assisted by {name}', insertProduct: 'Add product to draft',
        inquiry: 'Hello, I have a question about “{title}”: {url}'
      },
      title: 'Market', description: 'Curated goods, take what you love home',
      empty: 'Nothing on sale in this category yet',
      filters: {
        all: 'All',
        // The sub-row "All" means "everything under this root", not the whole storefront
        allChildren: 'All',
        currencyLabel: 'Currency filter',
        currencyAll: 'All',
        currencyCash: 'Cash',
        currencyPoints: 'Points',
        inStockOnly: 'In stock only',
        priceRangeLabel: 'Price range',
        minPrice: 'Min',
        maxPrice: 'Max',
        priceApply: 'Apply',
        cashUnit: '¥',
        pointsUnit: 'pts',
        clear: 'Clear filters',
        empty: 'No products match the selected filters',
        priceError: {
          invalid: 'Enter a valid price',
          negative: 'Price cannot be negative',
          inverted: 'Minimum price cannot exceed maximum price'
        }
      },
      sort: { latest: 'Latest', sales: 'Best Selling', rating: 'Highest Rated', price: 'Price' },
      // The search box lives in the topbar; what is left here is the result banner and its exit
      search: {
        resultsFor: 'Results for “{keyword}”',
        clear: 'Clear',
        empty: 'No products match “{keyword}”'
      },
      resultCount: '{count} items',
      card: {
        money: '¥{amount}',
        points: '{points} points',
        // When both prices exist the buyer picks one; they are not added together
        priceSeparator: ' or ',
        from: 'from',
        noPrice: 'No price yet',
        soldOut: 'Sold out',
        unknownSeller: 'Unknown seller',
        discount: '{percent}% off',
        skuCount: '{count} options'
      },
      detail: {
        totalPrice: '{count} item(s), subtotal {price}, before shipping and checkout discounts',
        gallery: 'Product media and images',
        videoTab: 'Video',
        photosTab: 'Photos',
        galleryVideo: 'Product showcase video',
        mediaModeSwitch: 'Switch between product video and photos',
        previewImage: 'View larger image',
        noImage: 'No product image',
        imageLoadFailed: 'Could not load the product image',
        imagePosition: 'Product image {index} of {total}',
        skus: 'Choose a variant',
        galleryImage: 'Product image {index}',
        attributes: 'Specifications',
        viewGrid: 'Grid',
        viewList: 'List',
        skuView: 'Variant display mode',
        stock: '{count} in stock',
        unlimitedStock: 'In stock',
        quantity: 'Quantity',
        addToCart: 'Add to cart',
        buyNow: 'Buy now',
        favorite: 'Save',
        unfavorite: 'Saved',
        description: 'Details',
        addedToCart: 'Added to cart'
      },
      // Flash sale: prices are already discounted; this only says how much and for how long
      productDiscount: {
        ongoingBadge: '{percent}% off',
        ongoing: 'No scheduled end',
        badge: 'Flash sale · {percent}% off',
        endsIn: 'Ends in {time}',
        endsAt: 'Ends {time}',
        ended: 'The flash sale has ended — refresh for the current price',
        refresh: 'Refresh',
        days: '{count}d'
      },
      pricing: {
        title: 'Price and offers', activityPrice: 'Sale price', goodsPrice: 'Item subtotal',
        applied: 'Applied', available: 'Available', save: 'Save', saved: 'You save',
        quantityTotal: '{count} item(s)', details: 'Offer details', beforeDiscount: 'Before discount',
        productDiscount: 'Product discount',
        appliedRule: 'Applies to all variants. Already included in the price; no claim is needed.',
        shopDiscount: 'Shop spend and save',
        shopDiscountRule: 'Combine items from this shop at checkout. The highest eligible tier applies to discounted merchandise, for cash payments only.',
        checkoutNote: 'Amounts reflect the selected variant and quantity. Shipping and eligible offers are confirmed at checkout.',
        offersFailed: 'Shipping and shop offers are temporarily unavailable'
      },
      // Shop offers: for display only; checkout works out what an order actually costs
      offers: {
        title: 'Shop offers',
        shipping: 'Shipping',
        spendDiscount: 'Spend & save',
        shippingFee: 'Shipping {fee}',
        freeShipping: 'Free shipping',
        freeOverAmount: 'free over ¥{amount}',
        freeOverPoints: 'free over {points} points',
        separator: ', ',
        tier: 'Spend ¥{threshold}, save ¥{discount}',
        cashOnly: 'when paying with money',
        until: 'until {time}'
      },
      evaluations: {
        title: 'Reviews',
        summaryLink: '{count} reviews',
        positiveRate: '{rate}% positive',
        // The server buckets by stars: 4–5 positive, 3 neutral, 1–2 negative
        filters: { all: 'All', with_images: 'With photos', positive: 'Positive', neutral: 'Neutral', negative: 'Negative' },
        empty: 'No one has reviewed this product yet',
        emptyFiltered: 'No reviews match this filter',
        loadMore: 'Show more reviews',
        // Anonymous reviews and deleted accounts both read this way: the server sends no author either way
        anonymous: 'Anonymous buyer',
        sku: 'Variant: {name}',
        noText: 'This buyer left a rating without a comment',
        // Recorded by the system when the buyer did not review in time; never shown as the buyer's words
        systemDefault: 'Default positive review',
        systemDefaultText: 'The buyer did not review in time, so the system recorded a default positive review.',
        systemDefaultsIncluded: 'Includes {count} default positive reviews',
        reply: 'Seller reply: ',
        scoreLabel: 'Rating',
        scoreOption: '{score} stars, {name}',
        scoreNames: { 1: 'Very poor', 2: 'Poor', 3: 'Average', 4: 'Good', 5: 'Excellent' },
        photoOf: 'Photo {index} of {total}',
        previousPhoto: 'Previous photo',
        nextPhoto: 'Next photo'
      }
    },
    cart: {
      title: 'Cart',
      description: 'Pick what you want; checkout is grouped by seller',
      empty: 'Your cart is empty — go explore',
      browseMarket: 'Browse store',
      loadFailed: 'The cart could not be loaded. Please try again.',
      retry: 'Retry',
      unknownSeller: 'Unknown seller',
      unavailableGroup: 'Unavailable items',
      clearUnavailable: 'Clear unavailable',
      selectItem: 'Select this item',
      selectAll: 'Select all',
      selectedCount: '{count} selected',
      // The cart only adds up unit prices; shipping and spend-and-save are priced per shop at checkout
      total: 'Items: ',
      totalHint: 'Shipping and discounts are calculated at checkout',
      remove: 'Remove',
      checkout: 'Checkout'
    },
    checkout: {
      title: 'Confirm order',
      paymentRegion: 'Payment options',
      // Amounts come from the server-side quote (same pricing as the order); checked again on submit
      previewHint: 'Shipping, spend-and-save discounts and flash sales are calculated by the store. If a price changes before you submit, you will be asked to confirm the new total.',
      calculating: 'Calculating…',
      priceChanged: 'Prices changed — the totals were recalculated. Please review them before submitting.',
      summary: {
        goods: 'Items',
        discount: 'Spend & save',
        shipping: 'Shipping',
        freeShipping: 'Free',
        freeShippingGap: 'Add {amount} more for free shipping',
        subtotal: 'Subtotal'
      },
      address: {
        title: 'Shipping address',
        empty: 'No address yet. Add one before placing an order.',
        add: 'Add address',
        manage: 'Manage addresses',
        change: 'Change',
        collapse: 'Done',
        defaultTag: 'Default',
        saveAndUse: 'Save and use address',
        returnsToCheckout: 'Returns to Confirm order after saving',
        backToCheckout: 'Back to Confirm order'
      },
      sku: 'Variant',
      unitPrice: 'Unit price {price}',
      payment: 'Payment method',
      methods: {
        balance: { label: 'Wallet balance', available: 'Available ¥{amount}', insufficient: 'Not enough balance (¥{amount} available)' },
        cash: { label: 'Online payment', available: 'Alipay / WeChat via the payment gateway' },
        points: { label: 'Points', available: '{points} points available', insufficient: 'Not enough points ({points} available)' },
        // Unavailable methods stay listed with the reason instead of silently disappearing
        unsupported: 'Not accepted for these items'
      },
      // Points-only items inside a cash checkout are paid with points automatically
      pointsAlso: 'Plus {points} points for points-only items',
      itemCount: '{count} items',
      payable: 'Total',
      blockers: {
        empty: 'This variant is no longer available — pick another one',
        soldOut: 'This variant is sold out',
        address: 'Add a shipping address first',
        unpayable: '“{merchant}” mixes cash-only and points-only items; check them out separately',
        noMethod: 'Neither your balance nor your points cover this order'
      },
      submit: 'Pay now',
      submitCombined: 'Pay all now',
      submitting: 'Submitting…',
      submitted: 'Payment successful',
      combinedPaymentHint: 'Paying {count} seller orders together in one online payment. Each seller ships separately.',
      previousCheckout: 'This checkout already created orders with a different confirmation. Review them before paying.',
      submittedSplit: 'Order placed: split into multiple orders by seller — pay each one in the order center',
      submittedUnpaid: 'Order placed, but some orders are unpaid — finish paying in the order center'
    },
    orders: {
      passExpiry: 'Access after this purchase: {expiry}',
      passExpiryUnknown: 'This order did not record its resulting expiry. See Content access for your current entitlement.',
      paymentGroupSynced: 'Combined payment confirmed; {count} orders updated',
      title: 'My orders',
      detailTitle: 'Order detail',
      orderInfo: 'Order information',
      orderAmount: 'Order total',
      paidAmount: 'Paid',
      payableAmount: 'Amount due',
      priceBreakdown: 'Price details',
      // How the total adds up: shared by the buyer, seller and admin order pages
      charges: {
        goods: 'Items',
        discount: 'Spend & save',
        discountCashOnly: 'Spend & save (cash payments)',
        shipping: 'Shipping',
        freeShipping: 'Free'
      },
      numberLabel: 'Order number',
      copyNumber: 'Copy order number',
      copied: 'Order number copied',
      copyFailed: 'Could not copy. Select the order number to copy it manually.',
      createdAt: 'Placed at',
      paidAt: 'Paid at',
      paymentMethod: 'Payment method',
      paymentMethodValue: { points: 'Points', balance: 'Balance', cash: 'Online payment' },
      cancelledAt: 'Cancelled at',
      itemCount: '{count} items',
      placed: 'Order placed',
      paymentConfirmed: 'Payment confirmed',
      shipped: 'Shipped',
      completed: 'Completed',
      // End of the progress bar once an after-sale refund went through (replaces "Completed")
      refundCompleted: 'Refunded',
      progress: 'Order progress',
      eventDetails: 'View record details',
      loadFailed: 'Could not load the order. Please try again.',
      priceOptionsHint: 'This order supports cash or points. The prices above are the options available when it was placed.',
      statusHint: {
        pending_payment: 'Your order is ready for payment. If you have already paid, refresh the payment status.',
        paid: 'Payment received. The seller is preparing your shipment.',
        shipped: 'Your parcel is on its way. Confirm receipt once it arrives — we confirm automatically after the review window.',
        fulfilled: 'Your order is complete. Thank you for your support.',
        cancelled: 'This order is closed. No further payment is needed.',
        refunded: 'Your refund went back the way you paid. This order is closed.'
      },
      empty: 'No orders yet',
      emptyFiltered: 'No matching orders found',
      resetFilters: 'Reset filters',
      searchLabel: 'Search orders',
      searchPlaceholder: 'Search by order number, product, variant, or shop',
      filterAll: 'All',
      status: {
        pending_payment: 'Pending payment',
        paid: 'To ship',
        shipped: 'Shipped',
        fulfilled: 'Fulfilled',
        cancelled: 'Cancelled',
        refunded: 'Refunded'
      },
      afterSale: {
        title: 'Returns & refunds',
        apply: 'Request a refund',
        view: 'View request',
        applyHint: 'Something wrong with the item, or changed your mind? Ask for a refund or a return.',
        limitReached: 'This order has already had {max} refund requests and cannot take another. Contact the platform if you still need help.'
      },
      confirmReceipt: 'Confirm receipt',
      receiptConfirmed: 'Receipt confirmed',
      shipment: {
        title: 'Delivery',
        receiver: 'Ship to',
        address: 'Address',
        tracking: 'Tracking',
        trackQuery: 'Track parcel {trackingNo}',
        note: 'Seller note',
        notShipped: 'The seller has not shipped this order yet.'
      },
      orderNoLabel: 'Order',
      orderNo: 'Order {no}',
      merchant: 'Seller {id}',
      linesSummary: '{names} · {count} item(s)',
      detail: 'Details',
      buyAgain: 'Buy again',
      buyingAgain: 'Adding…',
      buyAgainAddedAll: 'Added {added} item(s) to your cart',
      buyAgainPartial: 'Added {added} item(s) to your cart; skipped {skipped} unavailable item(s)',
      buyAgainNoneAdded: 'None of the items in this order are currently available',
      goToCart: 'View cart',
      back: 'Back to orders',
      payWithPoints: 'Pay with points',
      payWithBalance: 'Pay with balance',
      balanceInsufficient: 'Insufficient balance (current ¥{amount})',
      payWithCash: 'Pay by cash',
      mixedPayment: 'This order mixes cash and points lines and cannot be paid in one go',
      sync: 'Refresh payment status',
      syncing: 'Refreshing…',
      synced: 'Payment status refreshed',
      cancel: 'Cancel order',
      cancelTitle: 'Cancel order',
      cancelHint: 'Cancel order {no}? Stock is returned and this cannot be undone.',
      cancelReason: 'Cancel reason: {reason}',
      paid: 'Paid order {no}',
      cancelled: 'Cancelled order {no}',
      operationFailed: 'Operation failed',
      events: 'Order activity',
      noEvents: 'No activity yet',
      eventTransition: '{from} → {to}',
      actor: { buyer: 'Buyer', merchant: 'Seller', admin: 'Platform', system: 'System' },
      lineProduct: 'Product',
      lineSku: 'Variant',
      lineUnitPrice: 'Unit price',
      lineQuantity: 'Qty',
      lineTotal: 'Subtotal',
      evaluation: {
        title: 'Review this item',
        evaluate: 'Write a review',
        evaluated: 'Reviewed',
        score: 'Rating',
        scoreRequired: 'Tap a star to rate',
        content: 'Your review (optional)',
        contentPlaceholder: 'How was it? Help other buyers decide',
        photos: 'Photos (optional)',
        addPhoto: 'Add photos',
        removePhoto: 'Remove photo {index}',
        photoLimit: 'Up to {max} photos — the extra ones were not uploaded',
        anonymous: 'Post anonymously',
        anonymousHint: 'Your name and avatar are hidden from shoppers and the seller',
        finalHint: 'Reviews cannot be edited once submitted',
        submit: 'Submit review',
        submitting: 'Submitting…',
        submitted: 'Review submitted — thanks for the feedback',
        hidden: 'This review was hidden by the platform and is no longer public. ',
        hiddenReason: 'Reason: {reason}'
      }
    },
    // The buyer's refund and return requests; the timeline and refund records are shared with the merchant side
    afterSales: {
      title: 'Returns & refunds',
      description: 'Every refund and return you asked for: follow its progress, send items back, or ask the platform to step in if you disagree with the seller.',
      detailTitle: 'Request detail',
      back: 'Back to requests',
      empty: 'No requests yet. To get a refund, open the order and choose "Request a refund".',
      loadFailed: 'Could not load the request. Please try again.',
      orderNoLabel: 'Order',
      orderNo: 'Order {no}',
      detail: 'Details',
      viewOrder: 'View order',
      unknownShop: 'Unknown shop',
      type: { refund_only: 'Refund only', return_and_refund: 'Return and refund' },
      typeHint: {
        refund_only: 'No need to send anything back — you are refunded once the seller agrees. For orders not shipped, not received, or not worth returning.',
        return_and_refund: 'Send the item back first; you are refunded once the seller confirms it arrived.'
      },
      status: {
        requested: 'Waiting for the seller',
        rejected: 'Declined by the seller',
        escalated: 'Platform reviewing',
        awaiting_return: 'Send the item back',
        return_shipped: 'Waiting for the seller to receive it',
        refunding: 'Refunding',
        refunded: 'Refunded',
        withdrawn: 'Withdrawn',
        closed: 'Closed'
      },
      statusHint: {
        requested: 'Your request is in. The seller has not answered yet.',
        rejected: 'The seller declined your request.',
        escalated: 'You asked the platform to step in. It will review the order and what both sides said, then decide.',
        awaiting_return: 'The seller agreed to the return. Send the item to the address below and enter the tracking number once it is on its way.',
        return_shipped: 'You sent the item back. Waiting for the seller to confirm it arrived.',
        refunding: 'The refund is on its way back the way you paid.',
        refunded: 'The refund went back the way you paid. This request is complete.',
        withdrawn: 'You withdrew this request.',
        closed: 'This request is closed.'
      },
      deadline: {
        requested: 'The seller has until {due} to answer; no answer by then counts as agreeing.',
        rejected: 'If you disagree, ask the platform to step in by {due}. After that the request closes.',
        awaiting_return: 'Send it back by {due}, or the request closes.',
        return_shipped: 'If the seller does not confirm by {due}, it counts as received and you are refunded.'
      },
      escalationExpired: 'The time to ask the platform to step in has passed. This request will close shortly.',
      refund: {
        title: 'Refund',
        explain: {
          points: '{points} points go back to your points account',
          balance: '¥{amount} goes back to your balance',
          cash: '¥{amount} goes back to the account you paid with; how long it takes depends on the payment provider'
        },
        route: {
          points: 'Back to your points account',
          balance: 'Back to your balance',
          cash: 'Back to the account you paid with'
        }
      },
      refunds: {
        title: 'Refund records',
        refundNo: 'Refund number',
        method: 'Refunded to',
        value: 'Refund',
        createdAt: 'Started at',
        finishedAt: 'Finished at',
        status: { processing: 'Processing', succeeded: 'Refunded', failed: 'Did not go through', unknown: 'Being checked' },
        problem: 'This refund ran into a problem. The platform is on it — your money is safe.'
      },
      timeline: {
        title: 'Progress',
        requested: 'Request submitted',
        transition: '{from} → {to}',
        refundUpdate: 'Refund progress updated',
        refundProgress: {
          RETRIED: 'The platform retried the refund',
          FAILED: 'This refund attempt did not go through; no money moved and the platform will follow up',
          UNKNOWN: 'The refund result is being verified with the payment channel'
        },
        empty: 'No activity yet'
      },
      actor: { buyer: 'Buyer', merchant: 'Seller', admin: 'Platform', system: 'System' },
      info: {
        title: 'Request',
        type: 'Type',
        reason: 'Reason',
        createdAt: 'Requested at',
        order: 'Order',
        shop: 'Shop'
      },
      resolution: { merchant: 'Seller\'s reply', admin: 'Platform\'s decision', system: 'System note', fallback: 'Note' },
      returnAddress: {
        title: 'Send it back to',
        hint: 'This is the address the seller gave when agreeing to the return. Please ship to it.',
        receiver: 'Recipient',
        phone: 'Phone',
        address: 'Address',
        copy: 'Copy recipient details',
        copied: 'Recipient details copied',
        copyFailed: 'Could not copy. Select the address to copy it manually.'
      },
      shipReturn: {
        title: 'Return shipment',
        hint: 'Once the item is on its way, enter the carrier and tracking number so the seller can follow it.',
        carrier: 'Carrier',
        trackingNo: 'Tracking number',
        submit: 'Submit shipment',
        done: 'Return shipment recorded'
      },
      returnShipment: { title: 'Your return shipment', tracking: 'Tracking', shippedAt: 'Sent at' },
      withdraw: {
        action: 'Withdraw request',
        title: 'Withdraw this request',
        hint: 'Withdrawing ends this request. It still counts — an order can have at most {max} requests.',
        confirm: 'Withdraw',
        done: 'Request withdrawn'
      },
      escalate: {
        action: 'Ask the platform to step in',
        title: 'Ask the platform to step in',
        hint: 'The platform reviews the order and what both sides said, then decides: if it sides with you, the refund goes ahead as requested; if not, the request closes.',
        noteLabel: 'Rebuttal note (optional)',
        notePlaceholder: 'Explain why you disagree with the seller’s decision so the platform can review it',
        evidenceLabel: 'Additional evidence photos (optional)',
        evidenceHint: 'Upload up to {max} private photos (JPEG, PNG, or WebP, max {maxMb} MB each). Only visible to the buyer, seller, and platform.',
        confirm: 'Ask the platform',
        done: 'The platform will review your request'
      },
      evidence: {
        label: 'Evidence photos (optional)',
        hint: 'Upload up to {max} private photos (JPEG, PNG, or WebP, max {maxMb} MB each). Only visible to the buyer, seller, and platform.',
        add: 'Add photo',
        remove: 'Remove photo',
        previewImage: 'View full photo ({index})',
        imageAlt: 'After-sales evidence photo {index}',
        lightboxTitle: 'Evidence photos',
        invalidType: 'Only JPEG, PNG, and WebP images are supported.',
        fileTooLarge: 'Each image must be {maxMb} MB or smaller.',
        tooMany: 'You can attach at most {max} photos.',
        uploadFailed: 'Failed to upload evidence photo. Please try again.'
      },
      request: {
        title: 'Request a refund',
        typeLabel: 'What would you like?',
        reason: 'Reason',
        reasonPlaceholder: 'Tell the seller what went wrong so they can sort it out quickly',
        reasonCount: '{count}/{max}',
        refundTitle: 'How you get your money back',
        wholeOrder: 'Requests cover the whole order: everything you paid goes back the way you paid.',
        remaining: 'An order can have at most {max} requests (withdrawn ones count). This order has {count} left.',
        submit: 'Submit request',
        submitting: 'Submitting…',
        submitted: 'Request submitted'
      }
    },
    payResult: {
      title: 'Payment result',
      description: 'Return confirmation from the payment gateway',
      success: 'Payment successful',
      successHint: 'The order is paid. The seller will process it shortly.',
      groupSuccessHint: 'Combined payment confirmed for {count} orders. Sellers will process them shortly.',
      pending: 'Confirming payment',
      pendingHint: 'The gateway callback can lag behind. If you have paid, wait a moment and refresh the status.',
      refresh: 'Refresh status',
      refreshing: 'Refreshing…',
      failed: 'Payment not completed',
      failedHint: 'The order is unpaid or cancelled. Contact support if in doubt.',
      viewOrder: 'View order',
      viewOrders: 'View orders',
      backToOrders: 'Back to orders',
      syncFailed: 'Unable to confirm payment status',
      syncFailedHint: 'The payment status query failed. Refresh to try again. Do not pay again if you have already paid.'
    }
  },
  recommendations: { title: 'More content', subtitle: 'Keep exploring popular works from the community' },
  detailError: { timeout: 'The request timed out. Check your connection and try again.' },
  contentMeta: { introduction: 'Introduction', tagged: 'Tag: {tag}', browseTag: 'Browse the tag “{tag}”', moreTags: 'Show {count} more tags', collapseTags: 'Collapse', allTags: 'All tags', clearTag: 'Clear tag filter', expandTitle: 'Expand full title', collapseTitle: 'Collapse title', actionsRegion: 'Content actions', sidebarRegion: 'Related information' },
  download: {
    settings: {
      title: 'Resource downloads', description: 'Set download conditions for each file and add attachments here. Playback and reading use their own access rules.',
      extraTitle: 'Extra downloadable files (optional)', extraDescription: 'Attach standalone extras such as walkthroughs, artbooks, or project files; set download conditions for main media directly in their cards above.',
      count: '{count} resources', permissionFor: 'Download condition for {name}',
      permission: 'Download condition', attachment: 'Attachment', attachments: 'Other resources', add: 'Add downloadable file', remove: 'Remove attachment', fileType: 'File type', unnamed: 'Resource #{id}',
      policies: { ALLOW: 'Allow downloads', DISABLED: 'Downloads disabled', SIGNIN: 'Sign in to download', REPLY: 'Comment to download', PASS: 'Active pass required' }
    },
    dialog: {
      title: 'Download resources', empty: 'No downloadable resources.',
      selectAll: 'Select all', selectNone: 'Clear', selectedCount: '{count} selected',
      cancel: 'Cancel', close: 'Close', confirm: 'Download selected', downloading: 'Downloading…',
      notes: 'Release notes', notice: 'Check the platform and architecture before downloading, and only run files from publishers you trust.'
    },
    links: { reveal: 'Get link', revealNamed: 'Get the link for {name}', open: 'Open link', extractionCode: 'Code', copyCode: 'Copy the extraction code' },
    feedback: { started: 'Started downloading the selected resources' },
    groups: { video: 'Video files', audio: 'Audio files', image: 'Images', cover: 'Cover', poster: 'Posters', subtitle: 'Subtitles', lyrics: 'Lyrics', archive: 'Game packages', ebook: 'Novel ebook' },
    ebook: { EPUB: 'EPUB · Chapter navigation', TXT: 'TXT · UTF-8 plain text', notice: 'Exports all currently published chapters. EPUB includes a table of contents; illustrations are represented by text descriptions. Choose a format supported by your reader.', failed: 'Could not download the ebook. Please retry.' },
    resource: { video: 'Video file', audio: 'Audio file', image: 'Image', cover: 'Cover', poster: 'Poster', subtitle: 'Subtitle', lyrics: 'Lyrics', archive: 'Archive', document: 'Document' }
  },
  taxonomy: {
    allCategories: 'All',
    emptyInCategory: 'No content in this category',
    breadcrumbLabel: 'Breadcrumb',
    seoTitle: '{name} · {section}',
    popularInCategory: 'Popular in this category',
    latestInCategory: 'Latest'
  },
  ratingGate: {
    title: 'This content is age-restricted',
    guestHint: 'This ADULT work requires an active premium pass. Sign in to check your access.',
    memberHint: 'This ADULT work requires an active premium pass. Review or redeem a plan in Content access.',
    getPass: 'View content access',
    login: 'Sign in to view'
  },
  uploader: {
    status: { idle: 'Waiting', initializing: 'Preparing', uploading: 'Uploading', paused: 'Paused', completing: 'Processing', completed: 'Upload complete', canceling: 'Canceling', canceled: 'Canceled', failed: 'Upload failed' },
    actions: { pause: 'Pause', resume: 'Resume', retry: 'Try again', cancel: 'Cancel', remove: 'Remove', selectFile: 'Select file' },
    recovery: { title: 'Pending uploads', selectSameFile: 'Select the same file again to resume uploading', fileMismatch: 'The selected file does not match the pending upload', expired: 'The upload session has expired' },
    errors: { create: 'Could not create the upload session', part: 'A file part could not be uploaded', complete: 'Could not complete the upload', cancel: 'Could not cancel the upload', timeout: 'Timed out while processing the media' }
  },
  user: {
    fallbackName: 'User {id}',
    emptyBio: 'This user has not filled in a bio yet'
  },
  literature: {
    detail: {
      words: '{count} words', minutes: 'About {count} min',
      readingGuide: 'Reading guide', collapseToc: 'Hide contents',
      notFound: 'This literary work does not exist', loadFailed: 'The literary work could not be loaded', retry: 'Reload', emptyBody: 'The author has not published the main text yet.',
      intro: 'About this work', toc: 'Contents', chapterCount: '{count} chapters', posterChapterCount: '{count} chapters', chapterWords: '{count} words',
      startReading: 'Start reading', continueReading: 'Continue · Ch. {chapter}',
      latestChapter: 'Updated {date}', updated: 'Last updated', updatedTo: 'Updated to', latest: 'Latest chapter', noChapters: 'No online chapters are available.',
      author: { followed: 'Following', follow: 'Follow', directMessage: 'Message', userCenter: 'Account', composeArticle: 'Publish', stats: { contents: 'Works', following: 'Following', followers: 'Followers' } },
      comments: { closed: 'Comment creation is currently disabled', title: 'Comments', sortHot: 'Popular', sortLatest: 'Latest', placeholder: 'Share your thoughts…', placeholderGuest: 'Sign in to leave a comment', submit: 'Post', submitting: 'Posting…', empty: 'No comments yet. Be the first!', like: 'Like', reply: 'Reply', cancelReply: 'Cancel', replyingTo: 'replying to', replyPlaceholder: 'Reply to {user}:', loadMore: 'Load more comments' },
      actions: { like: 'Like', favorite: 'Save', comment: 'Comment', share: 'Share' },
      commentItem: { levelBadge: 'LV1' }
    },
    reader: {
      backToWork: 'Back to the work', toc: 'Contents', closeToc: 'Close contents', sortAsc: 'Oldest first', sortDesc: 'Latest first', previous: 'Previous chapter', next: 'Next chapter',
      position: 'Chapter {current} of {total}', words: '{count} words in this chapter', publishedAt: 'Published {date}',
      end: 'This is the latest chapter',
      notFound: 'This chapter does not exist or was taken down', loadFailed: 'The chapter could not be loaded',
      retry: 'Try again', pager: 'Chapter navigation', toolbarLabel: 'Reader toolbar',
      expandComments: 'Show comments', collapseComments: 'Hide comments',
      settings: {
        trigger: 'Reading settings', title: 'Reading appearance', reset: 'Reset',
        fontFamily: 'Typeface',
        fonts: { sans: 'Sans', serif: 'Serif' },
        fontSize: 'Size',
        sizes: { sm: 'S', md: 'M', lg: 'L', xl: 'XL' },
        lineSpacing: 'Line height',
        spacings: { compact: 'Compact', normal: 'Default', relaxed: 'Relaxed' },
        pageWidth: 'Column width',
        widths: { compact: 'Narrow', standard: 'Standard', wide: 'Wide' },
        theme: 'Theme',
        themes: { default: 'Default', sepia: 'Sepia', warm: 'Warm', dark: 'Dark' }
      }
    }
  },
  game: {
    detail: {
      type: 'Game resource', developer: 'Developer', engine: 'Engine', views: 'Views', likes: 'Likes', unknown: 'Not provided',
      notFound: 'This game resource does not exist', loadFailed: 'The game details could not be loaded', retry: 'Reload', emptyBody: 'The publisher has not added a game description yet.',
      descriptionTitle: 'About this game', infoTitle: 'Game information', releaseDate: 'Release date', platformsLabel: 'Platforms', versionsLabel: 'Versions', updatedAt: 'Last updated {date}',
      cover: { title: 'Game cover and information', viewer: 'View the cover of {title}', expand: 'View full cover', loadFailed: 'The game cover could not be loaded. Try again.' },
      showcase: {
        title: 'Game showcase and information',
        viewer: 'View showcase item {index} of {title}',
        expand: 'View full screenshot',
        previous: 'Previous item',
        next: 'Next item',
        filmstrip: 'Trailers and screenshots',
        videoThumb: 'Trailer {index}',
        imageThumb: 'Screenshot {index}',
        playVideo: 'Play video',
        pauseVideo: 'Pause video',
        muteVideo: 'Mute',
        unmuteVideo: 'Unmute',
        fullscreenVideo: 'Fullscreen',
        seekVideo: 'Playback progress',
        retryVideo: 'Retry',
        videoLoadFailed: 'This trailer could not be loaded right now.'
      },
      packages: { codeCopied: 'Extraction code copied', copyFailed: 'Copy failed. Please copy the code manually.' },
      platforms: { WINDOWS: 'Windows', MACOS: 'macOS', LINUX: 'Linux', ANDROID: 'Android', IOS: 'iOS', WEB: 'Web', OTHER: 'Other' },
      author: { followed: 'Following', follow: 'Follow', directMessage: 'Message', userCenter: 'Account', composeArticle: 'Publish', stats: { contents: 'Works', following: 'Following', followers: 'Followers' } },
      comments: { closed: 'Comment creation is currently disabled', title: 'Comments', sortHot: 'Popular', sortLatest: 'Latest', placeholder: 'Share your thoughts…', placeholderGuest: 'Sign in to leave a comment', submit: 'Post', submitting: 'Posting…', empty: 'No comments yet. Be the first!', like: 'Like', reply: 'Reply', cancelReply: 'Cancel', replyingTo: 'replying to', replyPlaceholder: 'Reply to {user}:', loadMore: 'Load more comments' },
      actions: { like: 'Like', favorite: 'Save', comment: 'Comment', download: 'Download', share: 'Share' },
      commentItem: { levelBadge: 'LV1' }
    }
  },
  imageViewer: {
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    resetZoom: 'Reset zoom',
    panControls: 'Pan zoomed image',
    panUp: 'Pan up',
    panDown: 'Pan down',
    panLeft: 'Pan left',
    panRight: 'Pan right',
    zoomStatus: 'Zoom {percent}%',
    zoomResetStatus: 'Zoom reset to 100%',
    download: 'Download image',
    downloading: 'Downloading image…',
    choose: 'Choose image',
    preview: 'Image preview'
  },
  gallery: {
    detail: {
      type: 'Gallery work', images: 'Images', views: 'Views', likes: 'Likes',
      notFound: 'This gallery does not exist', loadFailed: 'The gallery could not be loaded', retry: 'Reload',
      emptyImagesTitle: 'No images yet', emptyImages: 'This gallery does not currently have any browsable images.', emptyBody: 'The publisher has not added a description yet.', descriptionTitle: 'About this work',
      openImage: 'Open image {number}', previous: 'Previous image', next: 'Next image', close: 'Close', loadMoreImages: 'Show {remaining} more images',
      imageLoading: 'Loading image {number}', imageLoadFailed: 'Image could not be loaded', viewAllImages: 'View all {count} images',
      author: { followed: 'Following', follow: 'Follow', directMessage: 'Message', userCenter: 'Account', composeArticle: 'Publish', stats: { contents: 'Works', following: 'Following', followers: 'Followers' } },
      comments: { closed: 'Comment creation is currently disabled', title: 'Comments', sortHot: 'Popular', sortLatest: 'Latest', placeholder: 'Share your thoughts…', placeholderGuest: 'Sign in to leave a comment', submit: 'Post', submitting: 'Posting…', empty: 'No comments yet. Be the first!', like: 'Like', reply: 'Reply', cancelReply: 'Cancel', replyingTo: 'replying to', replyPlaceholder: 'Reply to {user}:', loadMore: 'Load more comments' },
      actions: { like: 'Like', favorite: 'Save', comment: 'Comment', share: 'Share' },
      commentItem: { levelBadge: 'LV1' }
    }
  },
  music: {
    metadata: { views: 'views', likes: 'likes' },
    player: { region: 'Player', previous: 'Previous', next: 'Next', play: 'Play', pause: 'Pause', seek: 'Playback position', volume: 'Volume', repeat: 'Repeat: {mode}', shuffleOn: 'Shuffle: On', shuffleOff: 'Shuffle: Off', mute: 'Mute', unmute: 'Unmute', queue: 'Playlist', expandQueue: 'Show playlist', collapseQueue: 'Hide playlist', trackPosition: 'Track {current} of {total}', releasedOn: 'Released {date}', openFull: 'Full-screen player', error: 'Audio playback failed. Try another track.', repeatModes: { off: 'Off', all: 'All tracks', one: 'This track' } },
    source: { none: 'This release does not currently include a playable audio source.' },
    lyrics: { instrumental: 'Instrumental — enjoy the music.', loading: 'Loading lyrics…', loadFailed: 'Lyrics could not be loaded', tooLarge: 'Lyrics exceed the 256 KiB player preview limit. Use a smaller lyrics file.', retry: 'Try again', backToCurrent: 'Back to current line' },
    detail: {
      notFound: 'This music work does not exist',
      posterTrackCount: '{count} tracks',
      loadFailed: 'Failed to load music details', retry: 'Reload', emptyDescription: 'No description yet',
      author: { followed: 'Following', follow: 'Follow', directMessage: 'Message', userCenter: 'User center', composeArticle: 'New post', stats: { contents: 'Works', following: 'Following', followers: 'Followers' } },
      comments: { closed: 'Comment creation is currently disabled', title: 'Comments', sortHot: 'Popular', sortLatest: 'Latest', placeholder: 'Share your thoughts…', placeholderGuest: 'Sign in to leave a comment', submit: 'Post', submitting: 'Posting…', empty: 'No comments yet. Be the first!', like: 'Like', reply: 'Reply', cancelReply: 'Cancel', replyingTo: 'replying to', replyPlaceholder: 'Reply to {user}:', loadMore: 'Load more comments' },
      recommendations: { title: 'More music', subtitle: 'Continue listening on mobile' }, actions: { like: 'Like', favorite: 'Favorite', comment: 'Comment', download: 'Download', share: 'Share' }, commentItem: { levelBadge: 'LV1' }
    }
  },
  video: {
    detail: {
      notFound: 'This video does not exist',
      loadFailed: 'Failed to load. Please try again later.',
      retry: 'Reload',
      emptyDescription: 'No description yet', emptySourceTitle: 'No video yet', emptySource: 'This work does not currently include a playable video source.',
      subtitles: { label: 'Subtitles', off: 'Off', tooLarge: 'Subtitles exceed the 10 MiB player preview limit. Video can still play; use a smaller subtitle file.', loadFailed: 'Subtitles could not be loaded. Select them again in the subtitle settings to retry.' },
      watchingUnavailable: 'Viewer count unavailable',
      watchingSuffix: 'watching',
      danmakuCountPrefix: 'Danmaku',
      danmakuPlaceholder: 'Send a friendly danmaku',
      danmakuPlaceholderOff: 'Danmaku is off',
      danmakuPlaceholderGuestPrefix: 'Please',
      danmakuPlaceholderGuestSuffix: 'or',
      loginLink: 'sign in',
      registerLink: 'register',
      send: 'Send',
      sendGuest: 'Send',
      sendGuestNotice: 'Please sign in or register first',
      stylePanelTitle: 'Danmaku style',
      styleModeLabel: 'Mode',
      styleColorLabel: 'Color',
      styleToggleTitle: 'Danmaku style ({mode})',
      styleToggleTitleOff: 'Danmaku is off',
      modes: {
        scroll: 'Scroll',
        top: 'Top',
        bottom: 'Bottom'
      },
      menu: {
        videoStats: 'Video stats'
      },
      episodes: {
        title: 'Episodes',
        seeAll: 'All',
        toGrid: 'Switch to grid view',
        toList: 'Switch to list view',
        autoplayNext: 'Autoplay'
      },
      autoplay: {
        countdownNotice: 'Playing next: “{title}” in {seconds}s',
        playNow: 'Play now',
        cancel: 'Cancel'
      },
      resume: {
        notice: 'Resumed at {time}',
        restart: 'Restart',
        dismiss: 'Dismiss'
      },
      danmakuList: {
        title: 'Danmaku list',
        loading: 'Loading danmaku…',
        empty: 'No danmaku in this episode yet',
        loadFailed: 'Could not load danmaku list. Please try again.',
        loadMoreFailed: 'Could not load more danmaku.',
        loadMore: 'Load more',
        timeColumn: 'Time',
        contentColumn: 'Danmaku',
        seekAria: 'Jump to {time}: {text}'
      },
      danmakuSettings: {
        title: 'Danmaku settings',
        reset: 'Reset',
        shieldModes: 'Allowed modes',
        keywordsLabel: 'Blocked keywords',
        keywordsPlaceholder: 'Add keyword to block',
        regexLabel: 'Blocked regex rules',
        regexPlaceholder: 'Add regex pattern',
        add: 'Add',
        removeRule: 'Remove rule {rule}',
        displayLabel: 'Display',
        opacity: 'Opacity',
        speed: 'Scroll duration',
        fontSize: 'Font size',
        displayArea: 'Display area',
        errors: {
          empty: 'Please enter a value.',
          duplicate: 'This rule already exists.',
          limit: 'Maximum number of rules reached.',
          too_long: 'Regex pattern is too long (max 80 characters).',
          unsafe: 'Regex pattern is too complex and could slow down playback.',
          invalid: 'Invalid regular expression syntax.'
        }
      },
      author: {
        followed: 'Following',
        follow: 'Follow',
        directMessage: 'Message',
        userCenter: 'User center',
        composeArticle: 'New post',
        stats: {
          videos: 'Videos',
          contents: 'Works',
          following: 'Following',
          followers: 'Followers'
        }
      },
      comments: {
        closed: 'Comment creation is currently disabled',
        title: 'Comments',
        sortHot: 'Popular',
        sortLatest: 'Latest',
        placeholder: 'Share your thoughts…',
        placeholderGuest: 'Sign in to leave a comment',
        submit: 'Post',
        submitting: 'Posting…',
        empty: 'No comments yet. Be the first!',
        like: 'Like',
        reply: 'Reply',
        cancelReply: 'Cancel',
        replyingTo: 'replying to',
        replyPlaceholder: 'Reply to {user}:',
        loadMore: 'Load more comments'
      },
      recommendations: {
        title: 'You might like'
      },
      actions: {
        like: 'Like',
        favorite: 'Favorite',
        comment: 'Comment',
        download: 'Download',
        share: 'Share'
      },
      commentItem: {
        levelBadge: 'LV1'
      }
    }
  },
  creator: {
    brand: 'Creator Center',
    nav: {
      mobileLabel: 'Creator Center pages',
      groups: { workspace: 'Creator workspace', site: 'Site' },
      items: { home: 'Creator home', content: 'My works', topics: 'My topics', media: 'My files', data: 'Analytics', new: 'New work', returnHome: 'Back to site' }
    },
    mediaLibrary: {
      title: 'My files', description: 'View and manage your uploaded images, videos, audio and other files.',
      type: 'File type', allTypes: 'All types', status: 'Status', refresh: 'Refresh', loadMore: 'Load more',
      searchPlaceholder: 'Search by file name…',
      empty: 'No matching files', loadFailed: 'Could not load your media. Please retry.',
      rename: 'Rename', delete: 'Delete', filename: 'File name', extensionHint: 'Keep the original file extension. Renaming preserves the file address.',
      protectedHint: 'Remove references from works, revisions, avatars or other site content before deleting files in use.', inUse: 'In use',
      deleteConfirm: 'Delete “{name}”? This cannot be undone. The file will be removed from your library and storage.',
      renameFailed: 'Could not rename the file. Please retry.', deleteFailed: 'Could not delete the file. Please retry.',
      batchDeleteFailed: 'Could not delete the selected files. Please retry.',
      bulk: {
        selectAllUnused: 'Select all unused',
        deselectAllUnused: 'Clear unused selection',
        selectItem: 'Select file “{name}”',
        selectedCount: '{count} selected',
        limitHint: 'Up to {max} items per batch',
        deleteSelected: 'Delete selected',
        clearSelection: 'Clear selection',
        dialogTitle: 'Delete selected files',
        dialogMessage: 'Delete {count} selected unused files? This cannot be undone. The files will be removed from your library and storage.',
        dialogConfirm: 'Delete {count} files',
        allSucceeded: 'Deleted {succeeded} files',
        partialSuccessTitle: 'Deleted {succeeded} files, {failed} failed',
        allFailedTitle: 'Could not delete {failed} selected files',
        failureReasonItem: '#{id}: {reason}'
      },
      statuses: { READY: 'Ready', UPLOADING: 'Uploading', PROCESSING: 'Processing', FAILED: 'Failed', QUARANTINED: 'Quarantined' }
    },
    common: { notAvailable: 'Not available' },
    publish: { VIDEO: 'Publish video', MUSIC: 'Publish music', LITERATURE: 'Publish a novel', GALLERY: 'Publish gallery', GAME: 'Publish game', FORUM: 'New topic' },
    metrics: { views: 'Views', likes: 'Likes', comments: 'Comments', favorites: 'Favorites' },
    dashboard: {
      seoTitle: 'Creator Home', seoDescription: 'Review work statuses, cumulative metrics, and tasks.', title: 'Creator Home', updatedAt: 'Updated {date}', publishVideo: 'Publish video', publishMusic: 'Publish music', loadFailed: 'Creator data could not be loaded. Please try again.', viewAll: 'View all', workCount: '{count} works managed',
      summary: { published: 'Published', inReview: 'In review', toImprove: 'Needs work', views: 'Cumulative work views', likes: 'Cumulative likes' },
      onboarding: { title: 'Publish your first work', description: 'Choose video or music, complete the details and media, then submit it for review.', action: 'Create work' },
      recent: { title: 'Recent works', empty: 'No recent works' },
      top: { title: 'Top 5 works', empty: 'Published works will be ranked here' },
      pending: { title: 'Needs attention', empty: 'No works need attention' },
      quick: { title: 'Quick actions' }
    },
    works: {
      seoTitle: 'My Works', title: 'My works', description: 'View and manage all your works by type, status, and performance', loadFailed: 'Your works could not be loaded. Please try again.', emptyTitle: 'No matching works', emptyDescription: 'Adjust the filters or create a new work.',
      filters: { searchPlaceholder: 'Search by title or summary…', type: 'Content type', status: 'Status', sort: 'Sort', allTypes: 'All types', allStatuses: 'All statuses' },
      sort: { UPDATED: 'Recently updated', VIEWS: 'Most viewed', LIKES: 'Most liked' },
      columns: { work: 'Work', status: 'Status', updated: 'Updated', action: 'Action' },
      actions: { edit: 'Edit', view: 'View', viewUnavailable: 'Only published works have a public page', delete: 'Delete' },
      deleteDialog: {
        title: 'Delete work', message: 'After deleting “{title}”, it disappears from its page, search and your works list, and cannot be restored. Delete it?',
        confirm: 'Delete', cancel: 'Cancel', deleted: 'Deleted “{title}”'
      },
      bulk: {
        selectAllPage: 'Select all on this page',
        selectItem: 'Select work “{title}”',
        selectedCount: '{count} selected',
        limitHint: 'Up to {max} items per batch',
        archive: 'Bulk archive',
        moveToDraft: 'Move to draft',
        delete: 'Bulk delete',
        clearSelection: 'Clear selection',
        dialog: {
          deleteTitle: 'Delete selected works',
          deleteMessage: 'Delete {count} selected works? Deleted works disappear from their pages, search, and your works list, and cannot be restored.',
          deleteConfirm: 'Delete {count} works',
          archiveTitle: 'Archive selected works',
          archiveMessage: 'Archive {count} selected works? Published, draft, or rejected works will be archived; ineligible works will be skipped.',
          archiveConfirm: 'Archive',
          draftTitle: 'Move selected works to draft',
          draftMessage: 'Move {count} selected works to draft? Archived, in-review, or rejected works will become drafts; ineligible works will be skipped.',
          draftConfirm: 'Move to draft'
        },
        result: {
          deleteSucceeded: 'Deleted {succeeded} works',
          archiveSucceeded: 'Archived {succeeded} works',
          draftSucceeded: 'Moved {succeeded} works to draft',
          partialTitle: 'Completed {succeeded} works, {failed} failed',
          allFailedTitle: 'Action failed for {failed} selected works',
          failureReasonItem: '#{id}: {reason}'
        }
      }
    },
    data: {
      charts: { statusTitle: 'Publication status', allWorks: 'All works', interactions: 'Engagement breakdown', cumulative: 'Cumulative likes, comments and saves' },
      seoTitle: 'Analytics', title: 'Analytics', description: 'Cumulative metrics, publication status and published work rankings', loadFailed: 'Analytics could not be loaded. Please try again.',
      types: { title: 'Published by type', publishedTotal: '{count} published works' },
      top: { title: 'Top works', description: 'Ranked by cumulative work views', empty: 'No works are available to rank' },
      methodology: { title: 'How stats are counted', description: 'Totals cover all your non-deleted works (excluding community topics). Views count detail-page visits once per visitor per day rather than completed plays; likes, visible comments, and saves update automatically if removed.' }
    },
    list: {
      seoTitle: 'Creator Center', seoDescription: 'Manage your video and music works.', title: 'Creator Center', description: 'Manage published works and create video or music content', filters: 'Filter by content type',
      filter: { ALL: 'All', VIDEO: 'Video', MUSIC: 'Music' }, loadFailed: 'Your works could not be loaded. Please try again.', noSummary: 'No summary', emptyTitle: 'No works yet', emptyDescription: 'Choose a content type to create your first work.'
    },
    new: { seoTitle: 'New Work', seoDescription: 'Create a draft.', title: 'Choose a content type', description: 'The content type cannot be changed after creation. Choose the structure for this work.' },
    edit: { seoTitle: 'Edit Work', seoDescription: 'Edit a draft.', loadFailed: 'Editable content could not be loaded' },
    actions: { new: 'New work', edit: 'Edit', retry: 'Try again', back: 'Back to Creator Center', changeType: 'Choose another content type', preview: 'Preview', save: 'Save draft', saving: 'Saving', submit: 'Submit for review', publish: 'Publish', submitRevision: 'Submit revision', applyRevision: 'Update work', submitting: 'Submitting', reload: 'Load latest version' },
    revisionStatus: { DRAFT: 'Revision not submitted', IN_REVIEW: 'Revision in review', REJECTED: 'Revision rejected' },
    status: { DRAFT: 'Draft', IN_REVIEW: 'In review', REJECTED: 'Rejected', PUBLISHED: 'Published', ARCHIVED: 'Archived' },
    types: {
      VIDEO: { label: 'Video', description: 'Arrange video episodes, posters, and previews in order' },
      MUSIC: { label: 'Music', description: 'Edit release metadata and arrange tracks by disc and track number' },
      GALLERY: { label: 'Gallery', description: 'Upload a set of images, order them and caption each one' },
      LITERATURE: { label: 'Literature', description: 'Serialize a novel by chapter or publish a single piece' },
      GAME: { label: 'Game', description: 'Introduce a game and offer downloads for each version and platform' },
      FORUM: { label: 'Topic', description: 'Start a discussion or question in the community' }
    },
    visibility: { PUBLIC: 'Public', MEMBERS_ONLY: 'Members only', PRIVATE: 'Private', UNLISTED: 'Unlisted' },
    rating: { GENERAL: 'General', TEEN: 'Teen', ADULT: 'Adults only' },
    editor: {
      secondaryFieldsLabel: 'Cover and taxonomy settings',
      savedNeedsReload: 'The work was saved, but the editor has not synchronized. Copy any local changes you wish to keep, then reload before editing again.',
      autosave: {
        saving: 'Saving…',
        lastSavedAt: 'Saved at {time}',
        failed: 'Autosave failed · Unsaved changes'
      },
      recovery: {
        message: 'A local draft backup from {time} was found. Restore it or discard it.',
        messageFallback: 'An unsaved local draft backup was found. Restore it or discard it.',
        restore: 'Restore draft',
        discard: 'Discard'
      },
      preview: {
        dialogTitle: 'Draft preview',
        close: 'Close preview',
        untitled: 'Untitled draft',
        untitledItem: 'Untitled',
        emptyBody: 'No body content yet.',
        emptyChapters: 'No chapters added yet.',
        emptyChapterBody: 'This chapter has no text yet.',
        chapterUnloaded: 'This chapter’s body has not been loaded yet. Open it in the editor to load its text for preview.',
        emptyEpisodes: 'No video episodes added yet.',
        subtitleCount: '{count} subtitles',
        emptyTracks: 'No tracks added yet.',
        emptyImages: 'No gallery images added yet.',
        imageCount: '{count} images',
        noCaption: 'No caption',
        mediaCount: '{count} showcase items',
        emptyReleases: 'No versions added yet.',
        releaseResources: '{packages} files · {links} links'
      },
      notice: {
        inReview: 'This work is in review. Saving a draft withdraws it; submitting again puts the new version back in the queue.',
        rejected: 'This work was returned: {reason}\nEdit it and submit again.',
        publishedReview: 'This work is published. Your edits are kept as a revision and replace what readers see only after they are submitted and approved.',
        publishedDirect: 'This work is published. Saving a draft leaves the live version alone; submitting applies your edits right away.',
        revisionDraft: 'You have an unsubmitted revision. Readers still see the live version.',
        revisionInReview: 'Your revision is in review. Readers still see the live version; editing now updates the submitted revision.',
        revisionRejected: 'Your revision was returned: {reason}\nKeep editing and submit again, or discard the revision.',
        discardRevision: 'Discard revision', discarding: 'Discarding…',
        confirmDiscardTitle: 'Discard revision', confirmDiscard: 'All changes in the revision will be lost and the editor goes back to the live version. Discard it?', confirmDiscardAction: 'Discard', cancel: 'Cancel'
      },
      newTitle: 'New work', editTitle: 'Edit work', commonSection: 'Basic information', requiredHint: 'The title and primary media file are required. Drafts also receive basic format validation.', title: 'Title', titlePlaceholder: 'Enter a work title', summary: 'Summary', summaryPlaceholder: 'Briefly describe the work', body: 'Body', bodyPlaceholder: 'Start writing the body…', coverAsset: 'Work cover', attachUpload: 'Upload media', visibility: 'Visibility', rating: 'Content rating', category: 'Categories', categoryLoading: 'Loading categories…', categoryLoadFailed: 'Could not load categories.', categoryRetry: 'Retry', categoryEmpty: 'No categories available for this type.', tags: 'Tags', tagsPlaceholder: 'Enter a tag and press Enter', addTag: 'Add tag', removeTag: 'Remove tag {tag}', moveUp: 'Move up', moveDown: 'Move down', unsaved: 'Unsaved changes', saved: 'All changes saved', conflict: 'This work was updated elsewhere. Load the latest server version to avoid overwriting it.',
      richText: {
        collapse: 'Collapsible content', collapseTitle: 'Disclosure title', collapseDefault: 'Show details', spoiler: 'Spoiler text',
        quoteColor: 'Quote color', hiddenContent: 'Hidden content', removeHidden: 'Remove restriction',
        quoteTones: { default: 'Default', red: 'Red', blue: 'Blue', green: 'Green', purple: 'Purple', teal: 'Teal', yellow: 'Yellow', pink: 'Pink' },
        hiddenRules: { signin: 'Sign in to view', reply: 'Comment to view', pass: 'Active pass required' },
        locked: { signin: 'Sign in to view this content.', reply: 'Post a comment on this work to view this content.', pass: 'An active content pass is required to view this content.', restricted: 'This content is currently restricted.' },
        toolbar: 'Body formatting toolbar', editableLabel: 'Body editor', loading: 'Loading rich text editor', paragraph: 'Paragraph', heading1: 'Heading 1', heading2: 'Heading 2', heading3: 'Heading 3', bold: 'Bold', italic: 'Italic', underline: 'Underline', strike: 'Strikethrough', bulletList: 'Bulleted list', orderedList: 'Numbered list', blockquote: 'Block quote', code: 'Inline code', link: 'Link', undo: 'Undo', redo: 'Redo', linkPanel: 'Link settings', linkUrl: 'Link URL', linkPlaceholder: 'https://example.com', applyLink: 'Apply link', removeLink: 'Remove link', closeLink: 'Close link settings', characterCount: '{count} / {max} characters', limitReached: 'The body cannot exceed {max} characters. This change was not applied.', mention: 'Mention someone', mentionSearch: 'Search users', mentionSearching: 'Searching…', mentionEmpty: 'No matching users', mentionPrompt: 'Type a nickname or username', image: 'Insert image', imageUpload: 'Upload from device', imageLibrary: 'Choose from library', imageUploading: 'Uploading {name} ({percent}%)', imageFailed: 'Could not upload {name}', imageRetry: 'Upload again', imageDismiss: 'Remove', imageUnsupported: 'Not uploaded: {names} ({rules})'
      }
    },
    mediaAsset: {
      openPreview: 'Preview media',
      subtitlePreviewHint: 'Player subtitle previews support up to 10 MiB. Larger files can be stored but cannot be previewed in the player.',
      lyricsPreviewHint: 'Player lyrics previews support up to 256 KiB. Larger files can be stored but cannot be previewed in the player.',
      upload: 'Upload', chooseLibrary: 'Choose from library', replaceUpload: 'Replace by upload', replaceLibrary: 'Replace from library', remove: 'Remove', restoring: 'Restoring media details', restoreFailed: 'This media could not be restored. Choose or upload another file.', previewLoading: 'Loading preview', previewFailed: 'Preview unavailable',
      library: {
        title: { select: 'My Files', insert: 'Insert from My Files', add: 'Add from My Files' },
        hint: { select: 'Select one or more', insert: 'Select one or more. They are inserted in the order you pick them.', add: 'Select one or more. They are added in the order you pick them.' },
        confirm: { select: 'Select', insert: 'Insert', add: 'Add' },
        confirmCount: { select: 'Select ({count})', insert: 'Insert ({count})', add: 'Add ({count})' },
        picked: '{count} selected', pickedOf: '{count} of {max} selected', clear: 'Clear', full: 'Limit reached. Deselect one to choose another.', used: 'Added',
        inCurrentWork: 'In this work',
        scopeLabel: 'Media scope',
        allKinds: 'All types',
        searchPlaceholder: 'Search by filename (e.g. EP01, .ass, cover)…',
        clearSearch: 'Clear search query',
        emptySearch: 'No matching files found',
        loading: 'Loading', failed: 'Media library could not be loaded', empty: 'No files are available', retry: 'Try again', loadMore: 'Load more'
      },
      kind: { IMAGE: 'Image', VIDEO: 'Video', AUDIO: 'Audio', SUBTITLE: 'Subtitle', LYRICS: 'Lyrics', ARCHIVE: 'Archive', DOCUMENT: 'Document', OTHER: 'File' }
    },
    video: {
      section: 'Video episodes', description: 'Arrange episodes in playback order. At least one episode is required for review.', addEpisode: 'Add episode', episodeNumber: 'Episode {number}', episodeTitle: 'Episode title', videoAsset: 'Video file', posterAsset: 'Episode poster', removeEpisode: 'Remove episode', empty: 'Add the first video episode',
      subtitles: {
        title: 'Subtitles (optional)',
        hint: 'Upload VTT, SRT, ASS, or SSA multi-language subtitles; viewers can switch or turn them off in the player.',
        add: 'Add subtitle',
        file: 'Subtitle file',
        language: 'Language',
        label: 'Display label',
        labelPlaceholder: 'e.g. English, Simplified Chinese',
        bilingualZhEn: 'Chinese & English',
        default: 'Default on',
        remove: 'Remove subtitle',
        languages: {
          'zh-CN': 'Simplified Chinese',
          'zh-TW': 'Traditional Chinese',
          en: 'English',
          ja: 'Japanese',
          ko: 'Korean',
          ru: 'Russian',
          es: 'Spanish',
          fr: 'French',
          de: 'German',
          und: 'Other language'
        },
        issues: {
          fileRequired: 'Upload or select a subtitle file, or remove this row.',
          duplicate: 'Duplicate subtitle file for the same language or duplicate default subtitle per language.'
        }
      }
    },
    music: {
      section: 'Release and tracks', description: 'Maintain release metadata and track order. At least one track is required for review.', addTrack: 'Add track', albumTitle: 'Release title', albumArtist: 'Release artist', releaseDate: 'Release date', trackNumberLabel: 'Track {number}', trackTitle: 'Track title', artist: 'Artist', discNumber: 'Disc', trackNumber: 'Track', audioAsset: 'Audio file', coverAsset: 'Track cover', lyricsOptional: 'Lyrics (optional)', removeTrack: 'Remove track', empty: 'Add the first music track',
      lyricsSection: {
        file: 'Lyrics file',
        format: 'Lyrics format',
        formats: { LRC: 'LRC synced lyrics', PLAIN: 'TXT plain lyrics' },
        offsetMs: 'Time offset (ms)',
        offsetHint: 'Positive values delay lyrics and negative values advance them (e.g. +200 or -300). Applies to LRC only.',
        emptyHint: 'Upload a .lrc synced lyrics file or .txt plain text lyrics file directly; format is inferred automatically.',
        legacyBadge: 'Inline lyrics',
        legacyInlineNotice: 'This track currently uses migrated inline text lyrics; upload a .lrc or .txt file to replace it.',
        clearLegacy: 'Clear lyrics'
      }
    },
    gallery: {
      section: 'Gallery images', description: 'Drag images or use the arrows to reorder. Without a chosen cover, the first image is used in lists.', add: 'Add images', fromLibrary: 'Choose from library',
      layout: 'Layout', layouts: { MASONRY: 'Masonry', GRID: 'Grid', SLIDESHOW: 'Slideshow' }, count: '{count} / {max} images',
      batchDownloadLabel: 'Image downloads', mixedDownloadPolicy: 'Mixed per image',
      empty: 'No images yet', dropHint: 'Drop images here or click to choose ({rules})',
      imageNumber: 'Image {number}', editDetails: 'Edit details of image {number}', hasDetails: 'Has details', details: 'Details of image {number}',
      imageTitle: 'Image title', caption: 'Caption', altText: 'Alt text', altTextHelp: 'A short description for screen readers',
      moveBefore: 'Move earlier', moveAfter: 'Move later', setCover: 'Use as cover', cover: 'Cover', remove: 'Remove image',
      uploadStatus: { queued: 'Queued', uploading: 'Uploading {percent}%', waiting: 'Uploaded, waiting for earlier images', failed: 'Upload failed' },
      retry: 'Upload again', cancelUpload: 'Cancel', dismiss: 'Dismiss',
      unsupported: 'Not added: {names} ({rules}).', overflow: 'A gallery holds up to {max} images; {count} were not added.',
      alreadyAdded: 'Skipped images that are already in the gallery.', movedFromDescription: 'Added {count} images to the gallery. Gallery images belong here; the description cannot contain images.',
      issues: { required: 'Add at least one image before submitting.', too_many: 'A gallery holds up to {max} images.' }
    },
    game: {
      infoSection: 'Game information', infoDescription: 'Optional. Filled-in fields appear in the info panel on the game page.',
      developer: 'Developer', engine: 'Engine', enginePlaceholder: 'e.g. Unity, RPG Maker', releaseDate: 'First release date',
      showcase: {
        section: 'Trailers and screenshots',
        description: 'Optional. Add gameplay videos and screenshots for the hero carousel on the game page; trailers appear first, followed by the cover and screenshots.',
        count: '{count} / {max} items ({videos} / {maxVideos} videos)',
        upload: 'Upload media',
        libraryImages: 'Images from library',
        libraryVideos: 'Videos from library',
        empty: 'Drop or click to add gameplay trailers and screenshots (optional)',
        dropHint: '{rules}',
        itemNumber: 'Showcase item {number}',
        previewItem: 'Preview showcase item {number}',
        videoBadge: 'Video',
        coverBadge: 'Cover',
        moveBefore: 'Move earlier',
        moveAfter: 'Move later',
        setCover: 'Use as cover',
        remove: 'Remove item',
        captionLabel: 'Caption for item {number}',
        captionPlaceholder: 'Optional short caption, e.g. Gameplay trailer',
        dismiss: 'Dismiss',
        unsupported: 'Not added: {names} ({rules}).',
        overflow: 'Up to {max} showcase items allowed; {count} were not added.',
        videoOverflow: 'Up to {max} trailers allowed; {count} videos were not added.',
        alreadyAdded: 'Skipped media already in the list.',
        issues: {
          too_many: 'Up to {max} showcase items are allowed.',
          too_many_videos: 'Up to {maxVideos} trailers are allowed.'
        }
      },
      releasesSection: 'Versions and downloads', releasesDescription: 'Each version can hold uploaded files or cloud-drive links. At least one download is required before submitting for review; the game page lists versions in this order.',
      supportedHosts: 'Supported cloud drives: {names}',
      addRelease: 'Add version', addFirstRelease: 'Add the first version', emptyReleases: 'Put files or cloud-drive links under a version',
      releaseNumber: 'Version {number}', unnamedRelease: 'Unlabeled version',
      versionName: 'Version number', versionPlaceholder: 'e.g. 1.0.2 (optional)', releaseDateLabel: 'Release date',
      notes: 'Release notes', notesPlaceholder: 'Changes, installation steps, etc. (optional)',
      moveReleaseUp: 'Move version up', moveReleaseDown: 'Move version down', removeRelease: 'Delete version',
      packagesSection: 'Files', packagesHint: 'Platform and architecture are prefilled from the file name.',
      addPackage: 'Add file', packageFile: 'File', packageLabel: 'Name', packageLabelPlaceholder: 'e.g. Base game, language pack (optional)',
      platform: 'Platform', architecture: 'Architecture', removePackage: 'Delete file',
      linksSection: 'Cloud-drive links', linkPrivacy: 'Link addresses and extraction codes are shown only to signed-in readers, never on public pages.',
      addLink: 'Add link', linkLabel: 'Name', linkLabelPlaceholder: 'e.g. Google Drive', linkUrl: 'Link',
      extractionCode: 'Extraction code', extractionCodePlaceholder: 'Leave blank if none', removeLink: 'Delete link',
      platforms: { WINDOWS: 'Windows', MACOS: 'macOS', LINUX: 'Linux', ANDROID: 'Android', IOS: 'iOS', WEB: 'Web', OTHER: 'Any / other' },
      architectures: { ANY: 'Any', X86: 'x86 (32-bit)', X64: 'x64 (64-bit)', ARM: 'ARM (32-bit)', ARM64: 'ARM64' },
      issues: { required: 'Add at least one download (a file or a cloud-drive link) before submitting for review.', too_many: 'Up to {releases} versions and {packages} files in total.' },
      fieldIssues: {
        duplicateVersion: 'This version number is already used (case-insensitive; only one version can be left unnumbered).', fileRequired: 'Choose or upload a file, or delete this row.',
        duplicateFile: 'This file has already been added elsewhere.', invalidUrl: 'Enter a full link starting with https://.',
        hostNotAllowed: 'Links to this site are not supported yet. Use a supported cloud drive.', invalidCode: 'The extraction code cannot contain spaces.'
      }
    },
    literature: {
      intro: 'About this work', introPlaceholder: 'Introduce the novel: synopsis, setting, update plans… (the text itself goes into the chapters below)',
      chapters: {
        section: 'Chapters', summary: '{count} chapters · {words} words', toc: 'Table of contents',
        add: 'Add chapter', empty: 'No chapters yet — write the first one', defaultTitle: 'Chapter {number}', untitled: 'Untitled chapter',
        title: 'Title of chapter {number}', titlePlaceholder: 'e.g. Chapter 1: First meeting', body: 'Text', bodyPlaceholder: 'Start writing this chapter…',
        words: '{count} words', unpublished: 'Not published', hasIssue: 'This chapter needs attention',
        loading: 'Loading the text', loadFailed: 'The text of this chapter could not be loaded',
        remove: 'Delete chapter', confirmRemoveTitle: 'Delete chapter', confirmRemove: 'Delete “{title}”? It takes effect when you save the work and cannot be undone.', confirm: 'Delete', cancel: 'Cancel',
        issues: { required: 'Write at least one chapter before submitting.', too_many: 'A work can have at most 2000 chapters.' }
      }
    },
    validation: { formInvalid: 'Check required fields, media files, and ordering numbers, then try again.', required: 'Complete the required field.', invalid: 'The input format is invalid.', too_long: 'The content exceeds the allowed length.', too_many: 'There are too many items.', too_many_videos: 'There are too many videos.', duplicate: 'A duplicate item exists.', image_not_allowed: 'The description cannot contain images. Put images in the gallery instead.', host_not_allowed: 'Links to this site are not supported yet.' }
  },
  collections: {
    allFavorites: 'All Favorites',
    defaultBadge: 'Default',
    itemCount: '{count} works',
    visibility: {
      PUBLIC: 'Public',
      PRIVATE: 'Private'
    },
    picker: {
      title: 'Save to collection',
      subtitle: 'Choose one or more folders for “{title}”',
      subtitleFallback: 'Choose one or more folders for this work',
      loadFailed: 'Could not load your folders. Please retry.',
      empty: 'No folders yet. Create one to start organizing.',
      done: 'Done',
      createToggle: 'New folder',
      createCancel: 'Cancel',
      createSubmit: 'Create & save',
      creating: 'Creating…',
      addedFeedback: 'Added to “{name}”',
      removedFeedback: 'Removed from “{name}”',
      createdAndAddedFeedback: 'Created “{name}” and saved this work'
    },
    form: {
      createTitle: 'New collection folder',
      editTitle: 'Edit collection folder',
      nameLabel: 'Folder name',
      namePlaceholder: 'e.g. Fan Music Picks, Reference Art…',
      descriptionLabel: 'Description (optional)',
      descriptionPlaceholder: 'Briefly describe what you save in this folder',
      visibilityLabel: 'Visibility',
      visibilityPublicHint: 'Visitors can view this folder and its works on your profile',
      visibilityPrivateHint: 'Visible only to you and hidden from public profile views',
      nameRequired: 'Please enter a folder name',
      nameTooLong: 'Folder name cannot exceed 100 characters',
      descriptionTooLong: 'Description cannot exceed 500 characters',
      submitCreate: 'Create',
      submitSave: 'Save',
      saving: 'Saving…'
    },
    manage: {
      newFolder: 'New folder',
      editFolder: 'Edit',
      deleteFolder: 'Delete',
      makePublic: 'Make public',
      makePrivate: 'Make private',
      deleteConfirmTitle: 'Delete folder',
      deleteConfirmMessage: 'Delete folder “{name}”? This removes the folder and its saved links and cannot be undone.',
      deleteConfirmAction: 'Delete',
      defaultDeleteDisabled: 'The default folder cannot be deleted',
      createdFeedback: 'Created folder “{name}”',
      updatedFeedback: 'Saved folder changes',
      deletedFeedback: 'Deleted folder “{name}”',
      visibilityUpdatedPublic: 'Set “{name}” to Public',
      visibilityUpdatedPrivate: 'Set “{name}” to Private',
      emptyFolder: 'No works in this folder yet',
      noDescription: 'No description',
      loadFailed: 'Could not load collection folders'
    },
    filters: {
      typeLabel: 'Filter collections by content type',
      searchLabel: 'Search saved works',
      searchPlaceholder: 'Search title or tags',
      emptyFiltered: 'No saved works match your filters',
      resetFilters: 'Reset filters',
      types: {
        ALL: 'All',
        VIDEO: 'Video',
        MUSIC: 'Music',
        GALLERY: 'Gallery',
        GAME: 'Game',
        LITERATURE: 'Literature'
      }
    },
    cardActions: {
      menuLabel: 'Collection item actions',
      menuLabelWithTitle: 'Collection actions for “{title}”',
      removeFromFolder: 'Remove from folder',
      removeFromAll: 'Remove from favorites',
      moveToFolder: 'Move to folder',
      removedFromFolder: 'Removed from “{name}”',
      removedFromAll: 'Removed from your favorites',
      removeFailed: 'Could not remove work from collection',
      movedToFolder: 'Moved to “{name}”',
      moveFailed: 'Could not move work to folder',
      moveDialogTitle: 'Move to folder',
      moveDialogSubtitle: 'Choose a destination folder for “{title}”',
      moveDialogSubtitleFallback: 'Choose a destination folder for this work',
      moveDialogEmpty: 'No other folders available yet. Create one to move this work.',
      moveDialogCreateFolder: 'New folder',
      moving: 'Moving…'
    }
  }
}
