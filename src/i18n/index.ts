import { create } from 'zustand'
import { BRAND } from '@/brand'
import { en, hi, type StringKey } from './strings'

export type Lang = 'en' | 'hi'

const KEY = 'fittrack-lang'
const DICTS: Record<Lang, Record<StringKey, string>> = { en, hi }

function readLang(): Lang {
  try {
    return localStorage.getItem(KEY) === 'hi' ? 'hi' : 'en'
  } catch {
    return 'en'
  }
}

export const useLang = create<{ lang: Lang; setLang: (lang: Lang) => void }>((set) => ({
  lang: readLang(),
  setLang: (lang) => {
    try {
      localStorage.setItem(KEY, lang)
    } catch {
      /* private mode: fine */
    }
    document.documentElement.lang = lang
    set({ lang })
  },
}))

/** A line of wording in the given language, with {coach} and any {vars} filled in. */
export function translate(lang: Lang, key: StringKey, vars: Record<string, string> = {}) {
  const all: Record<string, string> = { coach: BRAND.coachName, ...vars }
  return DICTS[lang][key].replace(/\{(\w+)\}/g, (_, name: string) => all[name] ?? `{${name}}`)
}

/** `t('nav.today')` in the client's chosen language. */
export function useT() {
  const lang = useLang((s) => s.lang)
  return (key: StringKey, vars?: Record<string, string>) => translate(lang, key, vars)
}
