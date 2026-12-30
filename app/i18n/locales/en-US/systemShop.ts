/**
 * Copy shared by the platform shop (decorations, content passes): prices, durations, validity and paying from the wallet.
 */
export default {
  systemShop: {
    price: {
      points: '{points} points',
      amount: '¥{amount}'
    },
    duration: {
      permanent: 'Permanent',
      days: '{days} days'
    },
    expiry: {
      permanent: 'Never expires',
      until: 'Valid until {date}',
      expired: 'Expired on {date}'
    },
    method: 'Payment method',
    methods: {
      points: 'Points',
      balance: 'Balance'
    },
    funds: {
      points: '{points} points available',
      balance: 'Balance ¥{amount}'
    },
    insufficient: {
      points: 'Not enough points',
      balance: 'Not enough balance'
    },
    rechargeHint: 'Short on balance? Top up first, then come back.',
    shortOfFunds: 'Your wallet just ran short, so nothing was charged.',
    recharge: 'Top up your wallet',
    earnPointsHint: 'Short on points? Earn points through daily check-ins and growth tasks.',
    shortOfPoints: 'You just ran short on points, so nothing was charged.',
    earnPoints: 'Check in to earn points',
    confirm: 'Pay {price}',
    paying: 'Paying…',
    receipt: '{expiry}. Purchase number {purchaseNo}; the charge is listed in your wallet history.'
  }
}
