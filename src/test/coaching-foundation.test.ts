import { describe, expect, it } from 'vitest'
import { translate } from '@/i18n'
import { en, hi } from '@/i18n/strings'

describe('client app wording', () => {
  it('has every English line in Hindi, none left blank', () => {
    expect(Object.keys(hi).sort()).toEqual(Object.keys(en).sort())
    for (const [key, value] of Object.entries(hi)) expect(value.trim(), key).not.toBe('')
  })

  it('keeps the same {placeholders} in both languages', () => {
    const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    for (const key of Object.keys(en) as (keyof typeof en)[]) expect(vars(hi[key]), key).toEqual(vars(en[key]))
  })

  it('fills in the coach name and other values', () => {
    expect(translate('en', 'common.with')).toBe('with Coach Rafey')
    expect(translate('hi', 'today.greeting', { name: 'Aman' })).toBe('नमस्ते Aman')
  })
})
