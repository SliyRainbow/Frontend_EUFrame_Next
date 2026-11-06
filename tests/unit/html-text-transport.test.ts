import { decodeTransportText, escapeHtml } from '../../app/utils/html-escape'

it('decodes only the transport layer while preserving user-written entities and markup as text', () => {
  expect(decodeTransportText('&lt;b&gt;A &amp; B&lt;/b&gt; &amp;lt; &quot;x&quot; &#39;y&#39;'))
    .toBe('<b>A & B</b> &lt; "x" \'y\'')
  expect(decodeTransportText('plain 🦄 [g=经典/1.gif]')).toBe('plain 🦄 [g=经典/1.gif]')
  expect(decodeTransportText(escapeHtml('<b>A & B</b> &lt;'))).toBe('<b>A & B</b> &lt;')
})
