/** Monday of the week, as YYYY-MM-DD. Unique across years, unlike a bare week number. */
export type WeekKey = string
/** Calendar month, as YYYY-MM. */
export type MonthKey = string
/** 1 = Monday … 7 = Sunday. */
export type DayIndex = 1 | 2 | 3 | 4 | 5 | 6 | 7

export const DAY_INDEXES: DayIndex[] = [1, 2, 3, 4, 5, 6, 7]

export interface PhotoRef {
  id: string
  name: string
  type: string
  size: number
}

/** One set. Strength uses weight and reps; cardio uses distance and time. */
export interface SetEntry {
  w: string
  r: string
  /** Cardio distance, km. */
  d?: string
  /** Cardio time, minutes. */
  t?: string
  /** Ticked off during the session. */
  done?: boolean
}

/** Sets a new exercise starts with. More can be added, without limit. */
export const STARTER_SETS = 3
/** The v14 tracker always stored six sets. */
export const LEGACY_SETS = 6

export type ExerciseKind = 'strength' | 'cardio'

export interface Exercise {
  id: string
  name: string
  sets: SetEntry[]
  /** Missing means strength. Cardio exercises (a run inside the session) log km and minutes. */
  kind?: ExerciseKind
  /**
   * Superset link. Exercises sharing a group are done back to back, round by round,
   * sit next to each other in the list and always have the same number of sets (rounds).
   */
  group?: string
}

/** How many exercises one superset can hold. */
export const SUPERSET_MAX = 4

export interface CardioEntry {
  id: string
  activity: string
  duration: string
  distance: string
  calories: string
  hr: string
}

export interface FitnessDay {
  type: string
  burn: string
  steps: string
  notes: string
  /** Hours slept the night before this day, e.g. 7.5. */
  sleep?: string
  /** Resting heart rate that morning, bpm. */
  rhr?: string
  /** WHOOP heart-rate variability that morning, ms. Filled by WHOOP sync only. */
  hrv?: string
  /** WHOOP recovery score that morning, 0–100. Filled by WHOOP sync only. */
  recovery?: string
  /** Minutes trained, for session load (RPE × minutes). */
  minutes?: string
  /** Morning weight, fasted after the toilet, kg. */
  weight?: string
  /** The end-of-day check-in for the trainer. */
  checkIn?: DailyCheckIn
  /** The morning plan: today's targets and habits, checked against the day at night. */
  plan?: DailyPlan
  strength: Exercise[]
  cardio: CardioEntry[]
}

export const MEALS = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'preWorkout', label: 'Pre-workout' },
  { id: 'postWorkout', label: 'Post-workout' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'other', label: 'Other / snacks' },
] as const

export type MealId = (typeof MEALS)[number]['id']

export interface FoodItem {
  id: string
  name: string
  cal: string
  pro: string
  carb: string
  fat: string
  fiber: string
}

export const SUPPLEMENT_SLOTS = [
  { id: 'preBreakfast', label: 'Pre-breakfast', short: 'PB' },
  { id: 'breakfast', label: 'Breakfast', short: 'B' },
  { id: 'lunch', label: 'Lunch', short: 'L' },
  { id: 'dinner', label: 'Dinner', short: 'D' },
] as const

export type SupplementSlot = (typeof SUPPLEMENT_SLOTS)[number]['id']
export type SupplementDoses = Partial<Record<SupplementSlot, string>>

/** A column of the supplement grid. Shared by every day so the stack is set up once. */
export interface SupplementColumn {
  id: string
  name: string
  /** Removed from the stack; still shown on days that already hold a dose. */
  archived?: boolean
}

export interface NutritionDay {
  meals: Partial<Record<MealId, FoodItem[]>>
  /** Keyed by SupplementColumn.id. */
  supplements: Record<string, SupplementDoses>
}

export const PHYSIQUE_FIELDS = [
  { key: 'weight', label: 'Weight', unit: 'kg' },
  { key: 'bp', label: 'Blood pressure', unit: '', text: true },
  { key: 'bmi', label: 'BMI', unit: '' },
  { key: 'bf', label: 'Body fat', unit: '%' },
  { key: 'lean', label: 'Lean mass', unit: 'kg' },
  { key: 'chest', label: 'Chest', unit: 'cm' },
  { key: 'armL', label: 'Arm left', unit: 'cm' },
  { key: 'armR', label: 'Arm right', unit: 'cm' },
  { key: 'foreL', label: 'Forearm left', unit: 'cm' },
  { key: 'foreR', label: 'Forearm right', unit: 'cm' },
  { key: 'abd', label: 'Abdominal', unit: 'cm' },
  { key: 'waist', label: 'Waist', unit: 'cm' },
  { key: 'hip', label: 'Hip', unit: 'cm' },
  { key: 'thighL', label: 'Thigh left', unit: 'cm' },
  { key: 'thighR', label: 'Thigh right', unit: 'cm' },
  { key: 'calfL', label: 'Calf left', unit: 'cm' },
  { key: 'calfR', label: 'Calf right', unit: 'cm' },
  { key: 'neck', label: 'Neck', unit: 'cm' },
] as const

export type PhysiqueKey = (typeof PHYSIQUE_FIELDS)[number]['key']
export type Physique = Partial<Record<PhysiqueKey, string>>

export const BODY_SLOTS = [
  { id: 'front', label: 'Front profile' },
  { id: 'left', label: 'Left profile' },
  { id: 'right', label: 'Right profile' },
  { id: 'back', label: 'Back profile' },
] as const

export const FACE_SLOTS = [
  { id: 'faceFront', label: 'Front face selfie' },
  { id: 'faceLeft', label: 'Left face selfie' },
  { id: 'faceRight', label: 'Right face selfie' },
] as const

/** The three weekly Instagram screenshots, in page order. */
export const CONTENT_SLOTS = [
  { id: 'content2', label: 'Instagram front page' },
  { id: 'dashboard', label: 'Professional dashboard' },
  { id: 'content3', label: 'Content' },
] as const

/** A slot from before the Instagram page was reorganised; shown only where it holds a photo. */
export const RETIRED_CONTENT_SLOT = { id: 'content1', label: 'Front profile / look (earlier slot)' } as const

/** The slots the v14 tracker had, for importing its backups. */
export const LEGACY_CONTENT_SLOTS = [
  { id: 'content1', label: 'Front profile / look' },
  { id: 'content2', label: 'Main Instagram page' },
  { id: 'content3', label: 'Additional weekly post' },
] as const

export const TEST_PHOTO_SLOTS = [
  { id: 'ftFront', label: 'Front progress photo' },
  { id: 'ftBack', label: 'Back progress photo' },
  { id: 'ftLeft', label: 'Left progress photo' },
  { id: 'ftRight', label: 'Right progress photo' },
] as const

export type BodySlot = (typeof BODY_SLOTS)[number]['id'] | (typeof FACE_SLOTS)[number]['id']
export type ContentSlotId =
  | (typeof CONTENT_SLOTS)[number]['id']
  | (typeof LEGACY_CONTENT_SLOTS)[number]['id']
export type TestPhotoSlot = (typeof TEST_PHOTO_SLOTS)[number]['id']

export interface ContentSlot {
  photo?: PhotoRef
  caption: string
}

/** `reach` keeps its old key: Instagram now calls accounts reached “viewers”. */
export const INSTAGRAM_FIELDS = [
  { key: 'followers', label: 'Followers', unit: '' },
  { key: 'views', label: 'Views', unit: '' },
  { key: 'reach', label: 'Viewers', unit: '' },
  { key: 'visits', label: 'Profile visits', unit: '' },
  { key: 'reels', label: 'Reels this week', unit: '' },
  { key: 'stories', label: 'Stories this week', unit: '' },
] as const

export type InstagramKey = (typeof INSTAGRAM_FIELDS)[number]['key']
/** `count` and `eng` are older fields, kept so earlier weeks and v14 imports keep their values. */
export type InstagramWeek = Partial<Record<InstagramKey | 'count' | 'eng' | 'notes', string>>

export interface WeekData {
  fitness: Partial<Record<DayIndex, FitnessDay>>
  nutrition: Partial<Record<DayIndex, NutritionDay>>
  physique: Physique
  instagram: InstagramWeek
  photos: Partial<Record<BodySlot, PhotoRef>>
  content: Partial<Record<ContentSlotId, ContentSlot>>
  finalized: boolean
  finalizedAt: string | null
  /** The athlete's own words on the week, for the weekly report. */
  reflection?: WeekReflection
}

export interface WeekReflection {
  win?: string
  obstacle?: string
  focus?: string
  /** The athlete's own rating of the week, 0–10. */
  rating?: number
}

export const FITNESS_TEST_SECTIONS = [
  {
    title: 'Assessment record',
    fields: [
      { key: 'rhr', label: 'Resting heart rate (BPM)', numeric: true },
      { key: 'bp', label: 'Blood pressure', placeholder: '116/72' },
      { key: 'pulse', label: 'Pulse', numeric: true },
      { key: 'bpCat', label: 'BP category' },
    ],
  },
  {
    title: 'Body measurements (cm)',
    fields: [
      { key: 'armR', label: 'Arm right', numeric: true },
      { key: 'armL', label: 'Arm left', numeric: true },
      { key: 'calfR', label: 'Calf right', numeric: true },
      { key: 'calfL', label: 'Calf left', numeric: true },
      { key: 'foreR', label: 'Forearm right', numeric: true },
      { key: 'foreL', label: 'Forearm left', numeric: true },
      { key: 'thighR', label: 'Mid-thigh right', numeric: true },
      { key: 'thighL', label: 'Mid-thigh left', numeric: true },
      { key: 'chest', label: 'Chest', numeric: true },
      { key: 'abd', label: 'Abdomen', numeric: true },
      { key: 'hip', label: 'Hips', numeric: true },
      { key: 'waist', label: 'Waist', numeric: true },
      { key: 'neck', label: 'Neck', numeric: true },
    ],
  },
  {
    title: 'Cardio-respiratory fitness: Rockport 1 mile test',
    fields: [
      { key: 'rockTime', label: 'Time' },
      { key: 'rockDist', label: 'Distance' },
      { key: 'rockPulse', label: 'Pulse' },
      { key: 'vo2', label: 'VO2max' },
      { key: 'rockCat', label: 'Fitness category' },
    ],
  },
  {
    title: 'YMCA step-up test',
    fields: [
      { key: 'stepHr', label: 'Heart rate (BPM)' },
      { key: 'stepCat', label: 'Fitness category' },
    ],
  },
  {
    title: 'Flexibility',
    fields: [
      { key: 'quad', label: 'Quadriceps' },
      { key: 'ham', label: 'Hamstring' },
      { key: 'hipFlex', label: 'Hip-flexors' },
      { key: 'shoulder', label: 'Shoulder mobility' },
      { key: 'sit', label: 'Sit & reach' },
    ],
  },
] as const

export type FitnessTestKey =
  (typeof FITNESS_TEST_SECTIONS)[number]['fields'][number]['key']

/** One exercise of a test's strength section. */
export interface StrengthEntry {
  id: string
  name: string
  sets: string
  reps: string
  /** This test's best. */
  pr: string
  /**
   * The best from before this test. Filled from earlier tests and then locked, so a
   * later edit or deletion elsewhere cannot change it. Typed by hand only when no
   * earlier record exists.
   */
  prevPr: string
  /** Date of the test prevPr was taken from. Empty when it was typed by hand. */
  prevFrom: string
}

/** One exercise of a test's endurance section. */
export interface EnduranceEntry {
  id: string
  name: string
  time: string
  distance: string
  hr: string
}

export type FitnessTest = {
  id: string
  date: string
  weight: string
  bf: string
  photos: Partial<Record<TestPhotoSlot, PhotoRef>>
  strength: StrengthEntry[]
  endurance: EnduranceEntry[]
} & Partial<Record<FitnessTestKey, string>>

export type GoalMetricId = 'steps' | 'burn' | 'intake' | 'weight' | 'bf'

export interface GoalEntry {
  target?: string
  /** Manual override. Empty means “use what the logs say”. */
  achieved?: string
  /** Weight and body fat only: where the period started. Empty means auto. */
  start?: string
}

export type GoalSet = Partial<Record<GoalMetricId, GoalEntry>>
export type GoalPeriod = 'weekly' | 'monthly'

/** 0–10 ratings from the trainer's guide: 0 none, 1–3 low, 4–6 moderate, 7–8 high, 9–10 very high. */
export const CHECKIN_RATINGS = [
  { key: 'intensity', label: 'Workout intensity', hint: 'How hard was today’s session?', goodHigh: true },
  { key: 'energy', label: 'Energy through the day', hint: 'How energetic did you feel?', goodHigh: true },
  { key: 'sleepQuality', label: 'Sleep quality', hint: 'How well did you sleep last night?', goodHigh: true },
  { key: 'soreness', label: 'Soreness', hint: 'Muscle soreness right now', goodHigh: false },
  { key: 'fatigue', label: 'Fatigue', hint: 'How tired is your body?', goodHigh: false },
  { key: 'stress', label: 'Stress', hint: 'Mental stress today', goodHigh: false },
  { key: 'discomfort', label: 'Discomfort or pain', hint: 'Joints, niggles, anything off', goodHigh: false },
] as const

export type CheckInRating = (typeof CHECKIN_RATINGS)[number]['key']

/** The daily post-training check-in. Numbers the logs or WHOOP already hold are not repeated here. */
export interface DailyCheckIn {
  /** Water drunk, litres. */
  water?: string
  ratings: Partial<Record<CheckInRating, number>>
  notes?: string
  /** When it was last sent to the trainer. */
  sentAt?: string
}

/**
 * Daily numeric targets. Each is measured from the day's own logs, so nothing is typed
 * twice: steps and calories burned from Train/WHOOP, water from the check-in, protein and
 * calories eaten from Fuel, sleep from Train/WHOOP, the session from Train.
 */
export const DAILY_TARGETS = [
  { key: 'steps', label: 'Steps', unit: '', limit: false },
  { key: 'water', label: 'Water', unit: 'L', limit: false },
  { key: 'protein', label: 'Protein', unit: 'g', limit: false },
  { key: 'carbs', label: 'Carbs', unit: 'g', limit: true },
  { key: 'calories', label: 'Calories eaten', unit: 'kcal', limit: true },
  { key: 'burn', label: 'Calories burned', unit: 'kcal', limit: false },
  { key: 'sleep', label: 'Sleep last night', unit: 'h', limit: false },
] as const

export type DailyTargetKey = (typeof DAILY_TARGETS)[number]['key']

/** A yes/no habit for the day, ticked off by hand. */
export interface DailyHabit {
  id: string
  label: string
  done?: boolean
}

/** Today's plan, set in the morning and reviewed at night. */
export interface DailyPlan {
  targets: Partial<Record<DailyTargetKey, string>>
  /** Planned session, e.g. "Push" or "Rest". Checked against Train. */
  session?: string
  /** One intention for the day, in the person's own words. */
  focus?: string
  habits: DailyHabit[]
  /** When the morning plan was sent to the trainer. */
  sentAt?: string
}

/** The person's standing plan: copied into each new day so mornings take seconds. */
export interface DailyTemplate {
  targets: Partial<Record<DailyTargetKey, string>>
  habits: string[]
}

/** Who receives the daily check-in. */
export interface TrainerContact {
  name: string
  /** WhatsApp number with country code, digits only, e.g. 919876543210. */
  whatsapp: string
}

/** A WHOOP band linked to this person, through the sync service. */
export interface WhoopLink {
  /** Secret id of the link on the sync service; works only with this hub's sync login. */
  linkId: string
  /** WHOOP's approval page, to open here or send to the client. */
  authUrl: string
  createdAt: string
  /** Name on the WHOOP account, once approved. */
  name?: string
  lastSync?: string
  /** WHOOP stopped accepting the saved access (password change, access removed). */
  needsReconnect?: boolean
  /** Approved before steps and calories were added: reconnect to bring those in too. */
  missingCycles?: boolean
  /** What the last sync received, so it's visible when something doesn't come through. */
  lastReport?: { days: number; sleep: number; steps: number; burn: number; latest: string | null }
}

export interface ModelStats {
  height?: string
  shoe?: string
  eyes?: string
  hair?: string
}

export interface Member {
  id: string
  name: string
  whoop?: WhoopLink
  /** Who this person's daily check-in goes to. */
  trainer?: TrainerContact
  /** Standing daily targets and habits; each new day starts from these. */
  dailyTemplate?: DailyTemplate
  /** Comp-card stats for modeling: height (cm), shoe size, eyes, hair. */
  modelStats?: ModelStats
  age: string
  weight: string
  bf: string
  createdAt: string
  weeks: Record<WeekKey, WeekData>
  fitnessTests: FitnessTest[]
  supplements: SupplementColumn[]
  goals: {
    weekly: Record<WeekKey, GoalSet>
    monthly: Record<MonthKey, GoalSet>
  }
}

export interface HubDoc {
  schema: 2
  /** Counts every edit, so two copies of the document can be ordered. */
  revision: number
  activeId: string
  members: Record<string, Member>
  lastBackupAt: string | null
  /** Set once the first-run “bring your old data” prompt has been dealt with. */
  importPromptDismissed: boolean
}
