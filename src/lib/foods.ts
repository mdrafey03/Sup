import { num } from './metrics'
import type { FoodItem, MealId, Member } from './types'

/** Turns what was typed for a meal into the dishes drawn on the 3D thali. */

export const FOOD_KINDS = ['roti', 'rice', 'meat', 'dal', 'curd', 'paneer', 'sabzi', 'oats', 'eggs', 'salad', 'fruit', 'nuts', 'drink', 'covered'] as const
export type FoodKind = (typeof FOOD_KINDS)[number]

/** First match wins within a food name, so "egg curry" is eggs and "paneer paratha" is paneer. */
const RULES: [RegExp, FoodKind][] = [
  [/whey|shake|milk\b|coffee|\btea\b|chai|juice|smoothie|lassi|chaas|buttermilk|दूध|चाय|कॉफ़ी/, 'drink'],
  [/\beggs?\b|omelet|omelette|अंड/, 'eggs'],
  [/paneer|tofu|पनीर/, 'paneer'],
  [/chicken|fish|mutton|prawn|salmon|tuna|turkey|kebab|keema|meat|beef|lamb|चिकन|मछली|मटन/, 'meat'],
  [/oats?\b|porridge|muesli|granola|cornflakes|dalia|ओट्स|दलिया/, 'oats'],
  [/roti|chapati|chapatti|phulka|paratha|naan|chilla|cheela|dosa|uttapam|bread|toast|wrap|रोटी|पराठा|चीला|डोसा|ब्रेड/, 'roti'],
  [/rice|biryani|pulao|poha|upma|khichdi|idli|quinoa|pasta|चावल|पोहा|खिचड़ी|इडली|उपमा/, 'rice'],
  [/\bdaa?l\b|sambar|rajma|chole|chana|chickpea|lentil|moong|soy|soup|दाल|राजमा|छोले|चना|सांभर|मूंग/, 'dal'],
  [/curd|yogh?urt|raita|dahi|दही|रायता/, 'curd'],
  [/salad|cucumber|tomato|carrot|sprouts|सलाद|खीरा/, 'salad'],
  [/almond|walnut|peanut|cashew|nuts?\b|seeds|makhana|बादाम|मूंगफली|अखरोट/, 'nuts'],
  [/banana|apple|orange|mango|papaya|berr|grape|melon|guava|kiwi|dates?\b|fruit|केला|सेब|फल|पपीता/, 'fruit'],
  [/sabzi|sabji|vegetable|veg\b|broccoli|spinach|palak|gobi|bhindi|beans|aloo|potato|mushroom|सब्ज़ी|सब्जी|पालक|आलू/, 'sabzi'],
]

export function foodKind(name: string): FoodKind | null {
  const n = name.trim().toLowerCase()
  if (!n) return null
  return RULES.find(([re]) => re.test(n))?.[1] ?? 'covered'
}

/** "2 roti, dal, sabzi, curd" → the dishes in it, each once, in the order they were written. */
export function foodKinds(...texts: string[]): FoodKind[] {
  const out: FoodKind[] = []
  for (const text of texts)
    for (const part of text.split(/[,+&/]|\band\b|\bwith\b|\bor\b|और|के साथ|वाला/)) {
      const kind = foodKind(part)
      if (kind && !out.includes(kind)) out.push(kind)
    }
  // A covered bowl stands in for "something I can't draw"; next to real dishes it only confuses.
  return out.length > 1 ? out.filter((k) => k !== 'covered') : out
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
