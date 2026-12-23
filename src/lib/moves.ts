import { EXERCISE_NAMES } from './exercise-names'

/** Finds the moving picture for an exercise from whatever was typed. */

const HINDI: [RegExp, string][] = [
  [/बेंच/g, 'bench'], [/प्रेस/g, 'press'], [/स्क्वा?ट/g, 'squat'], [/डेड ?लिफ्ट/g, 'deadlift'], [/ड[मं]्?बल|डम्बल/g, 'dumbbell'], [/बारबेल/g, 'barbell'],
  [/कर्ल/g, 'curl'], [/पुल[- ]?अप/g, 'pull up'], [/पुश[- ]?अप/g, 'push up'], [/शोल्डर/g, 'shoulder'], [/दौड़ना|दौड़/g, 'running'], [/वॉक|चलना/g, 'walking'],
  [/प्लैंक/g, 'plank'], [/लंज/g, 'lunge'], [/क्रंच/g, 'crunch'], [/साइकिल/g, 'cycling'],
]

/** Different ways of writing one word. Applied to what's typed and to the list alike. */
const SAME: [RegExp, string][] = [
  [/\bbent ?knee\b/g, 'bentknee'], [/\blow (to )?high\b/g, 'lowhigh'], [/\bhigh (to )?low\b/g, 'highlow'], [/\b(hammer strength|iso ?lateral)\b/g, 'machine'], [/\bb stance\b/g, 'kickstand'], [/\babs\b/g, 'ab'], [/\b(each|per|both|every) (side|arm|leg|hand)s?\b/g, ' '], [/\bbench ?press\b/g, 'bench press'], [/\bwood ?chop(per)?s?\b/g, 'woodchop'],
  [/\b(db|dumb ?bells?|dumbells?|dumbel)\b/g, 'dumbbell'], [/\b(bb|bar ?bells?|barbel)\b/g, 'barbell'], [/\bkb\b|\bkettle ?bells?\b/g, 'kettlebell'], [/\bbw\b|\bbody ?weight\b/g, 'bodyweight'],
  [/\brdl\b/g, 'romanian deadlift'], [/\bohp\b/g, 'overhead press'], [/\bbss\b/g, 'bulgarian split squat'], [/\bcgbp\b/g, 'close grip bench press'],
  [/\bdead ?lifts?\b/g, 'deadlift'], [/\b(pull|push|chin|sit|step|get|v) ups?\b/g, '$1up'], [/\b(pull|push|press) downs?\b/g, '$1down'], [/\bpressdown\b/g, 'pushdown'],
  [/\brack ?pulls?\b/g, 'rack pull'], [/\bpush ?press(es)?\b/g, 'push press'], [/\bface ?pulls?\b/g, 'face pull'], [/\bpull ?overs?\b/g, 'pullover'], [/\bkick ?backs?\b/g, 'kickback'],
  [/\b(t|tee) ?bar\b/g, 'tbar'], [/\be ?z ?(curl )?bar\b|\bez\b/g, 'ezbar'], [/\bcross ?overs?\b/g, 'crossover'], [/\bskull ?crushers?\b/g, 'skullcrusher'],
  [/\b(one|1|single|unilateral)[ -]?(arm|hand)(ed)?\b/g, 'singlearm'], [/\b(one|1|single)[ -]?(leg|legged)\b/g, 'singleleg'],
  [/\btri(cep|ceps|s)?\b/g, 'triceps'], [/\bbi(cep|ceps|s)?\b/g, 'biceps'], [/\b(delts?|deltoids?)\b/g, 'delt'], [/\bhams?\b/g, 'hamstring'], [/\bcalves\b/g, 'calf'], [/\babdominals?\b/g, 'ab'],
  [/\b(flyes?|flies|flys)\b/g, 'fly'], [/\blunges\b/g, 'lunge'], [/\bcrunches\b/g, 'crunch'], [/\bpresses\b/g, 'press'], [/\bpec ?dec?k?\b/g, 'pec deck'], [/\bstretches\b/g, 'stretch'],
  [/\b(side|lat|lateral) (raises?|laterals?)\b|\blaterals\b/g, 'lateral raise'], [/\b(swiss|exercise|gym) ?ball\b/g, 'stability ball'], [/\btrx\b/g, 'suspension'], [/\bresistance band\b|\bbanded\b/g, 'band'],
  [/\bworld s greatest\b/g, 'worlds greatest'], [/\bfarmers?( s)?\b/g, 'farmer'], [/\bcaptains?( s)?\b/g, 'captain'], [/\bdips\b/g, 'dip'], [/\bhip thrusters?\b/g, 'hip thrust'],
  [/\bmilitary\b/g, 'overhead'], [/\bstiff leg(ged)?\b|\bstraight leg(ged)? (?=deadlift)/g, 'stiffleg '], [/\bneck press\b/g, 'neckpress'],
]

/** Words that say nothing about the movement. */
const FILLER = new Set('the a an and with on in of for to my at then x sets set reps rep kg kgs lb lbs min mins minutes sec secs warm warmup heavy light slow tempo each per exercise workout drill superset dropset hold paused gym using both hiit outdoor indoor'.split(' '))

function words(text: string): string[] {
  let n = text.toLowerCase()
  for (const [re, to] of HINDI) n = n.replace(re, ` ${to} `)
  n = n.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim()
  for (const [re, to] of SAME) n = n.replace(re, to)
  return n
    .split(' ')
    .filter((w) => w && !FILLER.has(w) && !/^\d+(x\d*|kgs?|lbs?|s|min|rm)?$/.test(w))
    .map((w) => (w.length > 3 && /[^su]s$/.test(w) && !/^(triceps|biceps|press|worlds|cross|abs)$/.test(w) ? w.slice(0, -1) : w))
}
const key = (list: string[]) => [...list].sort().join(' ')
const slug = (name: string) => name.toLowerCase().replace(/[°'’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** What a short, everyday name means in the gym. */
const USUAL: Record<string, string> = {
  bench: 'Barbell Bench Press', 'incline bench': 'Barbell Incline Bench Press', 'incline press': 'Barbell Incline Bench Press', 'decline bench': 'Barbell Decline Bench Press', 'dumbbell press': 'Dumbbell Bench Press', 'dumbbell chest press': 'Dumbbell Bench Press',
  'chest press': 'Machine Chest Press', 'dumbbell incline chest press': 'Dumbbell Incline Bench Press', 'smith bench': 'Smith Machine Bench Press', 'smith press': 'Smith Machine Bench Press',
  squat: 'Barbell Back Squat', 'high bar squat': 'Barbell Back Squat', 'air squat': 'Bodyweight Squat', 'smith squat': 'Smith Machine Squat', 'split squat': 'Dumbbell Split Squat', 'goblet squat': 'Dumbbell Goblet Squat', 'sumo squat': 'Dumbbell Sumo Squat', 'bulgarian squat': 'Dumbbell Bulgarian Split Squat', 'bulgarian split squat': 'Dumbbell Bulgarian Split Squat',
  deadlift: 'Barbell Deadlift', 'romanian deadlift': 'Barbell Romanian Deadlift', 'stiffleg deadlift': 'Barbell Stiff-Leg Deadlift', 'sumo deadlift': 'Barbell Sumo Deadlift', 'singleleg romanian deadlift': 'Dumbbell Single-Leg Deadlift',
  'shoulder press': 'Dumbbell Shoulder Press', 'overhead press': 'Barbell Overhead Press', 'seated overhead press': 'Barbell Seated Overhead Press', 'seated barbell shoulder press': 'Barbell Seated Overhead Press', 'barbell shoulder press': 'Barbell Overhead Press', 'dumbbell overhead press': 'Dumbbell Shoulder Press', 'seated dumbbell overhead press': 'Dumbbell Seated Shoulder Press', 'seated dumbbell press': 'Dumbbell Seated Shoulder Press', 'seated shoulder press': 'Dumbbell Seated Shoulder Press', 'push press': 'Barbell Push Press', 'arnold press': 'Dumbbell Arnold Press',
  'standing dumbbell press': 'Dumbbell Shoulder Press', 'standing press': 'Barbell Overhead Press', 'standing barbell press': 'Barbell Overhead Press', 'standing shoulder press': 'Dumbbell Shoulder Press', 'seated barbell press': 'Barbell Seated Overhead Press', 'seated press': 'Dumbbell Seated Shoulder Press', 'seated arnold press': 'Dumbbell Arnold Press',
  'bent over lateral raise': 'Dumbbell Reverse Fly', 'bent over fly': 'Dumbbell Reverse Fly', 'shoulder shrug': 'Dumbbell Shrug', 'seated lateral raise': 'Dumbbell Seated Lateral Raise', 'lateral raise': 'Dumbbell Lateral Raise', 'front raise': 'Dumbbell Front Raise', 'rear delt fly': 'Dumbbell Reverse Fly', 'rear delt raise': 'Dumbbell Reverse Fly', 'rear delt': 'Dumbbell Reverse Fly', 'reverse fly': 'Dumbbell Reverse Fly', 'reverse pec deck': 'Reverse Pec Deck Fly', 'machine rear delt fly': 'Reverse Pec Deck Fly', 'cable rear delt fly': 'Cable High Reverse Fly', 'cable reverse fly': 'Cable High Reverse Fly', 'upright row': 'Barbell Upright Row', shrug: 'Dumbbell Shrug', 'face pull': 'Cable Face Pull',
  row: 'Barbell Bent-Over Row', 'bent over row': 'Barbell Bent-Over Row', 'pendlay row': 'Barbell Pendlay Row', 'dumbbell row': 'Dumbbell Single-Arm Row', 'singlearm row': 'Dumbbell Single-Arm Row', 'cable row': 'Cable Seated Row', 'seated row': 'Cable Seated Row', 'close grip cable row': 'Cable Seated Row', 'low row': 'Cable Seated Row', 'machine row': 'Machine Seated Row', 'high row': 'Machine High Row', 'chest supported row': 'Dumbbell Incline Row', 'chest supported dumbbell row': 'Dumbbell Incline Row', 'tbar row': 'Barbell T-Bar Row', 'seal row': 'Barbell Seal Row', 'rack pull': 'Barbell Rack Pull',
  'landmine row': 'Barbell T-Bar Row', 'meadows row': 'Barbell Single-Arm Landmine Row', 'kroc row': 'Dumbbell Single-Arm Row', 'lat prayer': 'Cable Straight-Arm Pulldown', 'lat pullover': 'Cable Straight-Arm Pulldown',
  pulldown: 'Lat Pulldown', 'wide grip lat pulldown': 'Lat Pulldown', 'wide grip pulldown': 'Lat Pulldown', 'cable lat pulldown': 'Lat Pulldown', 'close grip lat pulldown': 'Neutral-Grip Lat Pulldown', 'close grip pulldown': 'Neutral-Grip Lat Pulldown', 'v bar pulldown': 'Neutral-Grip Lat Pulldown', 'straight arm pulldown': 'Cable Straight-Arm Pulldown', 'rope pullover': 'Cable Straight-Arm Pulldown', 'cable pullover': 'Cable Straight-Arm Pulldown', pullover: 'Dumbbell Pullover', 'dumbbell pullover': 'Dumbbell Pullover',
  curl: 'Dumbbell Curl', 'biceps curl': 'Dumbbell Curl', 'dumbbell biceps curl': 'Dumbbell Curl', 'barbell biceps curl': 'Barbell Curl', 'cable biceps curl': 'Cable Curl', 'hammer curl': 'Dumbbell Hammer Curl', 'incline curl': 'Dumbbell Incline Curl', 'preacher curl': 'EZ Bar Preacher Curl', 'concentration curl': 'Dumbbell Concentration Curl', 'spider curl': 'Dumbbell Spider Curl', 'reverse curl': 'Barbell Reverse Curl', 'wrist curl': 'Barbell Wrist Curl', 'zottman curl': 'Dumbbell Zottman Curl', 'rope hammer curl': 'Cable Hammer Curl',
  'triceps pushdown': 'Cable Triceps Pushdown', pushdown: 'Cable Triceps Pushdown', 'rope pushdown': 'Cable Rope Triceps Pushdown', 'triceps extension': 'Cable Triceps Pushdown', 'triceps rope extension': 'Cable Rope Triceps Pushdown', 'cable triceps extension': 'Cable Triceps Pushdown', 'overhead triceps extension': 'Dumbbell Overhead Triceps Extension', 'overhead extension': 'Dumbbell Overhead Triceps Extension', 'dumbbell triceps extension': 'Dumbbell Overhead Triceps Extension', 'french press': 'EZ Bar Overhead Triceps Extension', 'rope overhead extension': 'Cable Overhead Triceps Extension', 'cable overhead extension': 'Cable Overhead Triceps Extension', skullcrusher: 'Barbell Lying Triceps Extension', 'ezbar skullcrusher': 'Barbell Lying Triceps Extension', 'dumbbell skullcrusher': 'Dumbbell Lying Triceps Extension', 'triceps kickback': 'Dumbbell Triceps Kickback', kickback: 'Dumbbell Triceps Kickback',
  dip: 'Chest Dip', 'parallel bar dip': 'Chest Dip', 'triceps dip': 'Triceps Dip', 'weighted dip': 'Weighted Chest Dip',
  fly: 'Dumbbell Fly', 'chest fly': 'Dumbbell Fly', 'cable fly': 'Cable Standing Chest Fly', 'cable chest fly': 'Cable Standing Chest Fly', 'cable crossover': 'Cable High-to-Low Fly', 'pec deck': 'Pec Deck Fly', 'machine fly': 'Pec Deck Fly', 'machine chest fly': 'Pec Deck Fly', 'pec fly': 'Pec Deck Fly', 'incline fly': 'Dumbbell Incline Fly',
  'leg curl': 'Lying Leg Curl', 'hamstring curl': 'Lying Leg Curl', 'nordic curl': 'Nordic Hamstring Curl', 'calf raise': 'Machine Standing Calf Raise', 'standing calf raise': 'Machine Standing Calf Raise', 'calf press': 'Leg Press Calf Raise', 'hip abduction': 'Machine Hip Abduction', 'leg abduction': 'Machine Hip Abduction', 'leg adduction': 'Machine Hip Adduction', 'hip adduction': 'Machine Hip Adduction', adductor: 'Machine Hip Adduction', abductor: 'Machine Hip Abduction', 'glute kickback': 'Cable Glute Kickback', 'cable kickback': 'Cable Glute Kickback', 'donkey kick': 'Donkey Kick',
  lunge: 'Forward Lunge', 'dumbbell lunge': 'Dumbbell Forward Lunge', 'side lunge': 'Lateral Lunge', 'hip thrust': 'Barbell Hip Thrust', 'machine back extension': 'Machine Back Extension', hyperextension: 'Back Extension', 'good morning': 'Barbell Good Morning',
  'cable crunch': 'Cable Kneeling Crunch', 'ab crunch': 'Crunch', ab: 'Crunch', 'ab wheel': 'Ab Wheel Rollout', 'leg raise': 'Lying Leg Raise', 'knee raise': 'Hanging Knee Raise', 'pallof press': 'Cable Pallof Press', 'side bend': 'Dumbbell Side Bend', woodchop: 'Cable High-to-Low Woodchop', 'hollow hold': 'Hollow Body Hold', 'hollow body': 'Hollow Body Hold',
  thruster: 'Barbell Thruster', 'farmer carry': "Dumbbell Farmer's Walk", 'farmer walk': "Dumbbell Farmer's Walk", 'turkish getup': 'Kettlebell Turkish Get-Up', 'power clean': 'Barbell Power Clean', clean: 'Barbell Clean', snatch: 'Barbell Snatch', 'landmine press': 'Barbell Landmine Press', 'battle rope': 'Battle Rope Alternating Wave',
  run: 'Running', jog: 'Running', jogging: 'Running', treadmill: 'Treadmill Running', 'treadmill run': 'Treadmill Running', 'treadmill jog': 'Treadmill Running', 'treadmill walk': 'Treadmill Walking', 'incline treadmill walk': 'Treadmill Incline Walk', 'incline walk': 'Treadmill Incline Walk', walk: 'Walking', 'brisk walk': 'Walking', 'brisk walking': 'Walking', 'morning walk': 'Walking', 'evening walk': 'Walking', step: 'Walking', hike: 'Walking', hiking: 'Walking',
  cycling: 'Stationary Bike', cycle: 'Stationary Bike', bike: 'Stationary Bike', spin: 'Stationary Bike', spinning: 'Stationary Bike', 'spin bike': 'Stationary Bike', 'indoor cycling': 'Stationary Bike', rowing: 'Rowing Machine', rower: 'Rowing Machine', 'cross trainer': 'Elliptical', stairmaster: 'Stair Climber', stair: 'Stair Climbing', skipping: 'Jump Rope', 'skipping rope': 'Jump Rope', swim: 'Swimming', boxing: 'Shadowboxing',
  'hip flexor stretch': 'Kneeling Hip Flexor Stretch', 'hamstring stretch': 'Standing Hamstring Stretch', 'quad stretch': 'Standing Quad Stretch', 'calf stretch': 'Standing Calf Stretch', 'chest stretch': 'Doorway Chest Stretch', 'thoracic rotation': 'Quadruped Thoracic Rotation', 'foam rolling': 'Foam Roller Upper Back Roll', 'foam roll': 'Foam Roller Upper Back Roll', 'foam roller': 'Foam Roller Upper Back Roll', mobility: "World's Greatest Stretch", yoga: 'Downward-Facing Dog', stretching: "World's Greatest Stretch", stretch: "World's Greatest Stretch", recovery: "Child's Pose",
}

/** What an extra word in a match costs. "Incline dumbbell press" is still the bench press, but a reverse fly is not a fly. */
const COST: Record<string, number> = { bench: 0.2, barbell: 0.3, shoulder: 0.3, dumbbell: 0.4, triceps: 0.4, chest: 0.4, machine: 0.5, cable: 0.5, bodyweight: 0.5, lat: 0.4, standing: 0.5, seated: 0.8, overhead: 0.8, ...Object.fromEntries('reverse incline decline side romanian crab nordic jump single singlearm singleleg landmine rotational twisting assisted lying kneeling'.split(' ').map((w) => [w, 2])) }
/** Words that can be dropped when nothing matches with them. */
const SOFT = new Set('standing seated grip close wide narrow neutral overhand underhand rope bar v straight plate loaded machine smith alternating alternate weighted deep full strict light flat olympic lever'.split(' '))

interface Entry {
  id: string
  name: string
  words: Set<string>
}
let index: { exact: Map<string, Entry>; all: Entry[]; vocabulary: Set<string> } | null = null

function build() {
  const exact = new Map<string, Entry>()
  const all: Entry[] = []
  const rows = EXERCISE_NAMES.split('\n').map((l) => l.split('|'))
  const byName = new Map<string, Entry>()
  for (const [name] of rows) {
    const entry = { id: slug(name), name, words: new Set(words(name)) }
    byName.set(name, entry)
    all.push(entry)
    const k = key([...entry.words])
    if (!exact.has(k)) exact.set(k, entry)
  }
  for (const [name, ...others] of rows)
    for (const other of others) {
      const k = key(words(other))
      if (!exact.has(k)) exact.set(k, byName.get(name)!)
    }
  for (const [short, name] of Object.entries(USUAL)) {
    const entry = byName.get(name)
    if (entry) exact.set(key(words(short)), entry)
  }
  return (index = { exact, all, vocabulary: new Set([...exact.keys()].flatMap((k) => k.split(' '))) })
}

/** One letter wrong, missing, extra or swapped. */
function near(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  const rest = (x: number, y: number) => a.slice(i + x) === b.slice(i + y)
  return rest(1, 1) || rest(1, 0) || rest(0, 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(2, 2))
}

function best(want: string[], all: Entry[]): Entry | null {
  let found: Entry | null = null
  let least = 1.05
  // One loose word ("press", "chest") could be anything.
  if (want.length < 2) return null
  for (const entry of all) {
    if (!want.every((w) => entry.words.has(w))) continue
    let cost = 0
    for (const w of entry.words) if (!want.includes(w)) cost += COST[w] ?? 1
    if (cost < least) {
      least = cost
      found = entry
    }
  }
  return found
}

const known = new Map<string, Move | null>()
export interface Move {
  id: string
  /** Lifted with a standard bar, so its plates can be worked out. */
  bar: boolean
}

/** The exercise's own moving picture. Null when unsure: a wrong demonstration is worse than none. */
export function moveFor(name: string): Move | null {
  if (known.has(name)) return known.get(name)!
  const { exact, all, vocabulary } = index ?? build()
  // A mistyped word becomes the one it's closest to; a word from outside the gym ends the search.
  const typed = [...new Set(words(name))].map((w) => (vocabulary.has(w) || w.length < 5 ? w : ([...vocabulary].find((v) => v.length > 3 && near(w, v)) ?? w)))
  let entry: Entry | null = null
  if (typed.length) {
    entry = exact.get(key(typed)) ?? best(typed, all)
    // Nothing with every word: leave out one that hardly matters, then all of those.
    const loose = typed.filter((w) => SOFT.has(w))
    for (const drop of [...loose.map((w) => [w]), loose]) {
      const rest = typed.filter((w) => !drop.includes(w))
      if (entry || !rest.length || !drop.length) continue
      entry = exact.get(key(rest)) ?? best(rest, all)
    }
  }
  const move = entry && { id: entry.id, bar: /^Barbell/.test(entry.name) && !/landmine|t-bar/i.test(entry.name) }
  known.set(name, move)
  return move
}
