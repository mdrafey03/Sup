import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Panel } from '@/components/shared/page'
import { todayKey } from '@/lib/dates'
import { newId } from '@/lib/factory'
import { foodKinds, regularFoods } from '@/lib/foods'
import { formatNumber, num, round1 } from '@/lib/metrics'
import { MEALS, type DayIndex, type FoodItem, type MealId, type NutritionDay, type WeekKey } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Scene } from '@/scenes/Scene'
import { mutateWithUndo, nutritionDraft, useMember } from '@/store/hub'

/** The meal most likely being logged at this hour. */
export function mealAt(hour: number): MealId {
  return hour < 11 ? 'breakfast' : hour < 16 ? 'lunch' : hour < 19 ? 'other' : 'dinner'
}

const sum = (foods: FoodItem[], key: 'cal' | 'pro') => foods.reduce((n, f) => n + (num(f[key]) ?? 0), 0)

/**
 * The meal on a plate. Whatever is typed in the meal below lands here, and foods eaten
 * often can be added again with one tap, with the same numbers as last time.
 */
export function FuelPlate({ week, day, nutrition }: { week: WeekKey; day: DayIndex; nutrition: NutritionDay | undefined }) {
  const member = useMember()
  const [meal, setMeal] = useState<MealId>(() => mealAt(new Date().getHours()))
  const foods = nutrition?.meals[meal] ?? []
  const names = foods.map((f) => f.name).join('|')
  const props = useMemo(() => ({ items: foodKinds(...names.split('|')) }), [names])
  const regulars = useMemo(() => regularFoods(member, meal, todayKey()), [member, meal])
  const label = MEALS.find((m) => m.id === meal)?.label ?? ''

  const add = (food: Omit<FoodItem, 'id'>) => {
    navigator.vibrate?.(12)
    mutateWithUndo(`${food.name} added to ${label.toLowerCase()}`, (m) => {
      const draft = nutritionDraft(m, week, day)
      ;(draft.meals[meal] ??= []).push({ ...food, id: newId() })
    })
  }

  return (
    <Panel className="mt-6 grid gap-4 md:grid-cols-2 md:items-center md:gap-6">
      <Scene name="thali" props={props} label={foods.length ? `${label}: ${names.split('|').join(', ')}` : `${label}: an empty plate`} className="h-64 md:h-80" />
      <div className="min-w-0">
        <div role="group" aria-label="Meal on the plate" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {MEALS.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={meal === m.id}
              onClick={() => setMeal(m.id)}
              className={cn(
                'min-h-9 shrink-0 cursor-pointer rounded-full px-3 text-sm font-medium transition-colors',
                meal === m.id ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground',
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className="mt-4 font-display text-2xl font-medium tracking-[-0.02em] tabular-nums">
          {foods.length ? `${formatNumber(round1(sum(foods, 'pro')))} g protein` : 'Nothing on the plate yet'}
        </p>
        <p className="text-sm text-muted-foreground tabular-nums">
          {foods.length ? `${formatNumber(round1(sum(foods, 'cal')), 0)} kcal at ${label.toLowerCase()}` : `Add a food to ${label.toLowerCase()} and it lands here.`}
        </p>
        {regulars.length > 0 && (
          <>
            <p className="mt-4 mb-2 text-xs font-medium text-muted-foreground">Your regulars. Tap to add again.</p>
            <div className="flex flex-wrap gap-1.5">
              {regulars.map((f) => (
                <button
                  key={f.name.toLowerCase()}
                  type="button"
                  onClick={() => add(f)}
                  className="flex min-h-10 max-w-full cursor-pointer items-center gap-1.5 rounded-xl border border-border px-3 text-left text-sm transition-colors hover:border-primary/50 hover:bg-accent"
                >
                  <Plus className="size-3.5 shrink-0 text-primary" aria-hidden />
                  <span className="truncate">{f.name}</span>
                  {num(f.pro) !== null && <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{f.pro} g</span>}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </Panel>
  )
}
