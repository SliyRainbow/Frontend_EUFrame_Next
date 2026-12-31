import { expect, test, type Page } from '@playwright/test'
import { useSockJsFallback } from '../fixtures/sockjs-fallback'
import { loginLiveFixture } from '../fixtures/live-login'

test.use({ locale: 'zh-CN' })
test.skip(process.env.EUFRAME_E2E_LIVE_BACKEND !== '1', 'Requires disposable accounts, PostgreSQL and the real message broker')

async function send(page: Page, text: string) {
  await expect(page.getByTestId('messages-chat-input')).toBeEnabled()
  await page.getByTestId('messages-chat-input').fill(text)
  await page.getByTestId('messages-chat-send').click()
  const bubble = page.locator('[data-testid^="messages-bubble-"]').filter({ hasText: text })
  await expect(bubble).toHaveAttribute('data-pending', 'false')
  return bubble
}

test('private chats deliver, acknowledge, restore history and isolate a third account', async ({ page: sender, browser, baseURL }, info) => {
  test.setTimeout(150_000)
  const device = info.project.name.endsWith('mobile') ? 'mobile' : 'desktop'
  const options = { baseURL, locale: 'zh-CN', viewport: sender.viewportSize(),
    isMobile: Boolean(info.project.use.isMobile), hasTouch: Boolean(info.project.use.hasTouch) }
  const receiverContext = await browser.newContext(options)
  const outsiderContext = await browser.newContext(options)
  const receiver = await receiverContext.newPage()
  const outsider = await outsiderContext.newPage()
  const errors: string[] = []
  for (const page of [sender, receiver, outsider]) {
    page.on('pageerror', error => errors.push(error.message))
    page.setDefaultTimeout(15_000)
    await page.emulateMedia({ reducedMotion: 'reduce' })
  }
  try {
    await useSockJsFallback(sender)
    await useSockJsFallback(receiver)
    let fallbackSent = false
    let fallbackOpened = false
    sender.on('response', (response) => {
      const path = new URL(response.url()).pathname
      if (path.endsWith('/xhr') && response.ok()) fallbackOpened = true
      if (path.endsWith('/xhr_send') && response.ok()) fallbackSent = true
    })
    await loginLiveFixture(sender, `chat_sender_${device}`)
    await loginLiveFixture(receiver, `chat_receiver_${device}`)
    const senderId = String((await (await sender.request.get('/api/v1/me/profile')).json()).data.id)
    const receiverId = String((await (await receiver.request.get('/api/v1/me/profile')).json()).data.id)
    await receiver.goto('/messages')
    await expect(receiver.getByTestId(`messages-conversation-unread-${senderId}`)).toHaveText('35')
    await sender.goto(`/messages?with=${receiverId}`)
    await expect(sender.getByTestId('messages-chat-header')).toContainText(`chat_receiver_${device}`)
    await expect(sender.locator('[data-testid^="messages-bubble-"]')).toHaveCount(30)
    await sender.getByTestId('messages-load-earlier').click()
    await expect(sender.locator('[data-testid^="messages-bubble-"]')).toHaveCount(35)
    await expect(sender.getByTestId('messages-load-earlier')).toHaveCount(0)

    await expect.poll(() => fallbackOpened && fallbackSent).toBe(true)
    const text = `实时私信 ${device} & <b>纯文本</b> &lt;`
    const sent = await send(sender, text)
    await expect(sent.locator('b')).toHaveCount(0)
    await expect(receiver.getByTestId(`messages-conversation-unread-${senderId}`)).toHaveText('36')
    const secondTab = await receiverContext.newPage()
    try {
      await secondTab.goto('/messages?with=' + senderId)
      await expect(secondTab.locator('[data-testid^="messages-bubble-"]').filter({ hasText: text })).toBeVisible()
      await expect.poll(async () => (await (await receiver.request.get('/api/v1/messages/unread')).json()).data.total).toBe(0)
    } finally {
      await secondTab.close()
    }
    // Fail the history transport once, then retry against the actual backend.
    await receiver.route('**/api/v1/messages/history?**', route => route.abort('failed'))
    await receiver.getByTestId(`messages-conversation-${senderId}`).click()
    await expect(receiver.getByTestId('messages-history-retry')).toBeVisible()
    await receiver.unroute('**/api/v1/messages/history?**')
    await receiver.getByTestId('messages-history-retry').click()
    await expect(receiver.locator('[data-testid^="messages-bubble-"]').filter({ hasText: text })).toBeVisible()
    await expect(receiver.getByTestId('messages-conversation-unread-' + senderId)).toHaveCount(0)
    await expect(sent.locator('[title="已读"]')).toBeVisible()
    const reply = `回复成功 ${device}`
    await send(receiver, reply)
    await expect(sender.locator('[data-testid^="messages-bubble-"]').filter({ hasText: reply })).toBeVisible()
    await receiver.reload()
    await receiver.getByTestId(`messages-conversation-${senderId}`).click()
    await expect(receiver.locator('[data-testid^="messages-bubble-"]').filter({ hasText: reply })).toBeVisible()
    await receiver.getByTestId('messages-load-earlier').click()
    await expect(receiver.locator('[data-testid^="messages-bubble-"]')).toHaveCount(37)
    expect((await (await receiver.request.get('/api/v1/messages/unread')).json()).data.total).toBe(0)

    await receiverContext.setOffline(true)
    try {
      await expect(receiver.getByTestId('messages-chat-send')).toBeDisabled()
      await expect(receiver.getByTestId('messages-chat-header')).toContainText('连接中断', { timeout: 45_000 })
      await receiver.getByTestId('messages-chat-input').fill('断线草稿')
      await send(sender, '断线期间的私信')
    } finally {
      await receiverContext.setOffline(false)
    }
    await expect(receiver.locator('[data-testid^="messages-bubble-"]').filter({ hasText: '断线期间的私信' }))
      .toHaveCount(1, { timeout: 35_000 })
    await expect(receiver.getByTestId('messages-chat-input')).toHaveValue('断线草稿')

    await loginLiveFixture(outsider, `chat_outsider_${device}`)
    for (const target of [senderId, receiverId]) {
      const history = await outsider.request.get(`/api/v1/messages/history?withUserId=${target}`)
      expect(history.status()).toBe(200)
      expect((await history.json()).data.list).toEqual([])
    }
    expect((await outsider.request.get(`/api/v1/messages/history?withUserId=${senderId}&beforeId=0`)).status()).toBe(400)
    await outsider.goto('/messages')
    await expect(outsider.getByTestId('messages-empty')).toBeVisible()
    expect(errors).toEqual([])
  } finally {
    await receiverContext.close()
    await outsiderContext.close()
  }
})
