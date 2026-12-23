import { num } from './metrics'
import type { FoodItem, MealId, Member } from './types'

/** Turns what was typed for a meal into the photos that land on the thali (public/food). */

/** First match wins within a food name, so "chicken biryani" is biryani and "paneer paratha" is a paratha. */
const RULES: [RegExp, string][] = [
  [/protein (bar|cookie|chips)|energy bar|green tea|black (tea|coffee)|lemon tea|(roast|bhun).*chana|soya?\b.*chunk/, 'other'],
  [/(banana|strawberry|mango|berry|fruit).*(shake|smoothie)|smoothie|milk ?shake/, 'fruitshake'],
  [/whey|shake|isolate|casein|\bscoops?\b|mass gainer|protein powder|प्रोटीन/, 'shake'],
  [/peanut ?butter|almond butter|\bpb\b/, 'peanutbutter'],
  [/sandwich|burger|सैंडविच/, 'sandwich'],
  [/omelett?e?|ऑमलेट|आमलेट/, 'omelette'],
  [/scrambled|bhurji|भुर्जी/, 'scrambled'],
  [/(fried|half ?fry|sunny).*egg|egg.*(fry|fried)|poached/, 'fried'],
  [/\beggs?\b(?!.*(curry|rice|biryani|roll|noodle))|अंड/, 'boiled'],
  [/biryani|pulao|pulav|fried rice|बिरयानी|पुलाव/, 'biryani'],
  [/paratha|parantha|naan|kulcha|पराठा|नान/, 'paratha'],
  [/dosa|uttapam|डोसा/, 'dosa'],
  [/idli|idly|इडली/, 'idli'],
  [/poha|पोहा/, 'poha'],
  [/pasta|macaroni|spaghetti|पास्ता/, 'pasta'],
  [/oats?\b|oatmeal|porridge|muesli|granola|cornflakes|dalia|ओट्स|दलिया/, 'oats'],
  [/salad|sprouts|सलाद/, 'salad'],
  [/bread|toast|ब्रेड|टोस्ट/, 'toast'],
  [/(palak|saag|spinach).*paneer|पालक पनीर/, 'palakpaneer'],
  [/paneer.*tikka|(grilled|tandoori) paneer/, 'paneertikka'],
  [/raw paneer|plain paneer|tofu/, 'rawpaneer'],
  [/paneer|पनीर/, 'paneer'],
  [/(chicken|mutton|keema|lamb|beef).*(curry|masala|gravy|butter|korma|handi)|butter chicken|mutton|keema|मटन/, 'chickencurry'],
  [/chicken|turkey|kebab|चिकन/, 'chicken'],
  [/fish|salmon|tuna|rohu|surmai|pomfret|मछली/, 'fish'],
  [/rajma|lobia|kidney bean|राजमा/, 'beans'],
  [/chole|chana(?! dal)|chickpea|छोले|चना/, 'chole'],
  [/\bdaa?l\b|sambar|lentil|moong|दाल|सांभर|मूंग/, 'dal'],
  [/curd|yogh?urt|raita|dahi|दही|रायता/, 'curd'],
  [/coffee|कॉफ़ी|कॉफी/, 'coffee'],
  [/\btea\b|chai|चाय/, 'tea'],
  [/juice|जूस/, 'juice'],
  [/milk\b|lassi|chaas|buttermilk|दूध|लस्सी|छाछ/, 'milk'],
  [/almond|badam|बादाम/, 'almonds'],
  [/walnut|akhrot|अखरोट/, 'walnuts'],
  [/cashew|kaju|काजू/, 'cashews'],
  [/peanut|moongfali|मूंगफली/, 'peanuts'],
  [/\bnuts?\b|dry ?fruits?|trail mix/, 'almonds'],
  [/banana|केला|केले/, 'banana'],
  [/\bapple|सेब/, 'apple'],
  [/\boranges?\b|mosambi|santra|संतरा/, 'orange'],
  [/mango|(^|\s)आम(\s|$)/, 'mango'],
  [/papaya|पपीता/, 'papaya'],
  [/water ?melon|तरबूज/, 'watermelon'],
  [/strawberr/, 'strawberries'],
  [/berr(y|ies)/, 'blueberries'],
  [/fruit|grape|guava|kiwi|melon|pear|plum|peach|pomegranate|pineapple|फल/, 'fruit'],
  [/broccoli/, 'broccoli'],
  [/(boiled|baked|roast(ed)?|sweet).*potato/, 'potato'],
  [/roti|chapatt?i|phulka|fulka|रोटी|चपाती/, 'roti'],
  [/sabzi|sabji|vegetable|veggie|\bveg\b|spinach|palak|gobi|bhindi|beans|aloo|potato|mushroom|सब्ज़ी|सब्जी|पालक|आलू|भिंडी|गोभी/, 'sabzi'],
  [/curry|kadhi|gravy|कढ़ी/, 'curry'],
  [/rice|chawal|चावल/, 'rice'],
  [/\bprotein\b/, 'shake'],
]
/** Every photo there is, for checks. */
export const FOOD_PHOTOS = [...new Set(RULES.map((r) => r[1]))]

const TALL = new Set(['shake', 'fruitshake', 'milk', 'juice', 'coffee', 'tea'])

export interface Served {
  photo: string
  /** As typed. Shown on the bowl when there is no photo of that food. */
  name: string
  /** Glasses and cups stand beside the thali. */
  drink: boolean
}

/** "2 roti, dal, egg and protein" → what to put on the thali, each once, in the order written. */
export function served(...texts: string[]): Served[] {
  const out: Served[] = []
  const put = (photo: string, name: string) => {
    if (out.some((s) => s.photo === photo && (photo !== 'other' || s.name.toLowerCase() === name.toLowerCase()))) return
    out.push({ photo, name, drink: TALL.has(photo) })
  }
  for (const text of texts)
    for (const part of text.split(/[,+&/\n;]|\band\b|\bwith\b|\bor\b|और|के साथ|वाला/)) {
      const n = part.trim().toLowerCase()
      if (!/\p{L}/u.test(n) || /^(\d+ ?(ml|l|glass(es)?)? ?(of )?)?water$/.test(n)) continue
      const photo = RULES.find(([re]) => re.test(n))?.[1] ?? 'other'
      // Two photos for one phrase: "dal rice", "rajma chawal", "chicken roti".
      put(photo, part.trim().replace(/^[\d.]+ ?(g|gm|ml|pcs?|x)?\b ?/i, '') || part.trim())
      if (/^(dal|beans|chole|curry|chickencurry|chicken|fish|paneer|curd|sabzi)$/.test(photo)) {
        if (/rice|chawal|चावल/.test(n)) put('rice', part.trim())
        if (/roti|chapati|रोटी/.test(n)) put('roti', part.trim())
      }
    }
  return out
}

const LOOKBACK_MS = 60 * 86_400_000

/**
 * The person's own regulars for a meal: foods logged in the last 60 days, most often first,
 * each with the numbers they typed last time. Foods without calories or protein are left out.
 */
export function regularFoods(member: Member, meal: MealId, today: string, limit = 8): Omit<FoodItem, 'id'>[] {
  const from = new Date(Date.parse(today) - LOOKBACK_MS).toISOString().slice(0, 10)
  const seen = new Map<string, { food: Omit<FoodItem, 'id'>; score: number }>()
  for (const week of Object.keys(member.weeks).sort()) {
    if (week < from || week > today) continue
    for (const day of Object.values(member.weeks[week].nutrition))
      for (const [id, foods] of Object.entries(day?.meals ?? {}))
        for (const { id: _, ...food } of foods ?? []) {
          const key = food.name.trim().toLowerCase().replace(/\s+/g, ' ')
          if (!key || (num(food.cal) === null && num(food.pro) === null)) continue
          const score = (seen.get(key)?.score ?? 0) + (id === meal ? 10 : 1)
          seen.set(key, { food: { ...food, name: food.name.trim() }, score })
        }
  }
  return [...seen.values()].sort((a, b) => b.score - a.score).slice(0, limit).map((s) => s.food)
}
