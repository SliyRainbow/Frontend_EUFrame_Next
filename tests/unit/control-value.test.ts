import { describe, expect, it } from 'vitest'
import { numberOf, selectedOf, textOf } from '../../app/utils/controlValue'

function eventWithTarget(target: unknown): Event {
  return { target } as unknown as Event
}

describe('controlValue', () => {
  describe('textOf', () => {
    it('extracts string values from event.target', () => {
      expect(textOf(eventWithTarget({ value: 'hello' }))).toBe('hello')
      expect(textOf(eventWithTarget({ value: '' }))).toBe('')
    })

    it('stringifies non-string values such as numbers', () => {
      expect(textOf(eventWithTarget({ value: 42 }))).toBe('42')
      expect(textOf(eventWithTarget({ value: 0 }))).toBe('0')
    })

    it('falls back to empty string when value is missing or nullish', () => {
      expect(textOf(eventWithTarget({}))).toBe('')
      expect(textOf(eventWithTarget({ value: null }))).toBe('')
      expect(textOf(eventWithTarget({ value: undefined }))).toBe('')
    })

    it('returns empty string when event.target is null', () => {
      expect(textOf(eventWithTarget(null))).toBe('')
    })
  })

  describe('selectedOf', () => {
    it('returns true only when event.target.selected is strictly true', () => {
      expect(selectedOf(eventWithTarget({ selected: true }))).toBe(true)
      expect(selectedOf(eventWithTarget({ selected: false }))).toBe(false)
    })

    it('does not coerce truthy non-boolean values to true', () => {
      expect(selectedOf(eventWithTarget({ selected: 'true' }))).toBe(false)
      expect(selectedOf(eventWithTarget({ selected: 1 }))).toBe(false)
      expect(selectedOf(eventWithTarget({ selected: {} }))).toBe(false)
    })

    it('returns false when selected is missing or event.target is null', () => {
      expect(selectedOf(eventWithTarget({}))).toBe(false)
      expect(selectedOf(eventWithTarget({ selected: undefined }))).toBe(false)
      expect(selectedOf(eventWithTarget(null))).toBe(false)
    })
  })

  describe('numberOf', () => {
    it('extracts numeric values from strings and numbers', () => {
      expect(numberOf(eventWithTarget({ value: '12.5' }))).toBe(12.5)
      expect(numberOf(eventWithTarget({ value: 0 }))).toBe(0)
      expect(numberOf(eventWithTarget({ value: '' }))).toBe(0)
    })

    it('returns NaN for non-numeric values, missing value, or null target', () => {
      expect(numberOf(eventWithTarget({ value: 'abc' }))).toBeNaN()
      expect(numberOf(eventWithTarget({}))).toBeNaN()
      expect(numberOf(eventWithTarget(null))).toBeNaN()
    })
  })
})
