import { parseCssDurationMs } from '../../app/utils/uiMotion'

describe('CSS duration parsing', () => {
  it.each([
    ['400ms', 400],
    ['.4s', 400],
    ['1.5s', 1500],
    [' 320ms ', 320],
    ['0s', 0]
  ])('converts %s to milliseconds', (value, expected) => {
    expect(parseCssDurationMs(value as string, 200)).toBe(expected)
  })

  it.each(['', 'invalid', '-1s', '20px'])('uses the fallback for %s', (value) => {
    expect(parseCssDurationMs(value, 400)).toBe(400)
  })
})
