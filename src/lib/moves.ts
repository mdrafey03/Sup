/** Which movement the figure performs for an exercise, from its name. */

export const MOVES = [
  'bench', 'incline', 'pushup', 'chestpress', 'fly', 'benchfly', 'ohp', 'seatedpress', 'lateral', 'front', 'rearfly', 'row', 'seatedrow', 'pulldown', 'pullup',
  'curl', 'pushdown', 'overhead', 'skull', 'squat', 'frontsquat', 'goblet', 'hinge', 'lunge', 'legpress', 'legext', 'legcurl', 'thrust', 'calf', 'crunch', 'legraise', 'plank', 'dip', 'shrug',
  'run', 'walk', 'cycle', 'rest',
] as const
export type Move = (typeof MOVES)[number]
export type Hold = 'barbell' | 'dumbbell' | 'cable' | 'none'

/** First match wins, so the specific names come first. */
const RULES: [RegExp, Move, Hold?][] = [
  [/^recovery$/, 'rest'],
  [/\brun|jog|sprint|skipping|jump rope|football|cricket|badminton|tennis|basketball|marathon|दौड़/, 'run'],
  [/treadmill|walk(?!ing lunge)|stair|elliptical|hike|hiking|\bsteps\b|वॉक/, 'walk'],
  [/cycl|bike|spin/, 'cycle'],
  [/rowing machine|\berg\b/, 'seatedrow', 'cable'],
  [/leg press/, 'legpress'],
  [/leg extension/, 'legext'],
  [/leg curl|hamstring curl|nordic/, 'legcurl'],
  [/leg raise|knee raise/, 'legraise'],
  [/calf|calves/, 'calf'],
  [/hip thrust|glute bridge/, 'thrust'],
  [/lunge|split squat/, 'lunge'],
  [/goblet/, 'goblet'],
  [/front squat/, 'frontsquat', 'barbell'],
  [/squat|hack|wall sit|स्क्वाट/, 'squat'],
  [/deadlift|\brdl\b|good morning|swing|back extension|डेडलिफ्ट/, 'hinge'],
  [/face ?pull|rear ?delt|reverse ?fly|reverse ?pec/, 'rearfly'],
  [/lateral|side raise/, 'lateral'],
  [/front raise/, 'front'],
  [/shrug|farmer|carry/, 'shrug'],
  [/upright row/, 'shrug'],
  [/pull[- ]?up|chin[- ]?up|पुल[- ]?अप/, 'pullup'],
  [/pull ?down|pullover/, 'pulldown', 'cable'],
  [/seated.*row|cable row|machine row/, 'seatedrow', 'cable'],
  [/row|t-bar|रो$/, 'row'],
  [/skull/, 'skull'],
  [/overhead (tricep|extension)|french press/, 'overhead'],
  [/push ?down|cable extension|kickback|tricep(s)? extension/, 'pushdown', 'cable'],
  [/\bdips?\b/, 'dip'],
  [/push[- ]?up|पुश[- ]?अप|burpee|mountain climber/, 'pushup'],
  [/machine.*(shoulder|overhead)|seated.*(shoulder|dumbbell|dumb bell|barbell) press/, 'seatedpress'],
  [/shoulder press|overhead press|military|\bohp\b|arnold|push press|शोल्डर प्रेस/, 'ohp'],
  [/incline.*(press|bench)/, 'incline'],
  [/(dumb ?bell|barbell|decline).*press/, 'bench'],
  [/machine.*(chest|press)|chest press|smith.*bench/, 'chestpress'],
  [/dumb ?bell fly/, 'benchfly', 'dumbbell'],
  [/fly|flye|pec deck|cable cross/, 'fly'],
  [/bench|floor press|डम्बल प्रेस|बेंच/, 'bench'],
  [/curl|hammer|preacher|कर्ल/, 'curl'],
  [/plank|dead bug|bird dog|ab wheel|pallof/, 'plank'],
  [/crunch|sit[- ]?up|russian|\babs?\b|core/, 'crunch'],
]

const HOLD: Partial<Record<Move, Hold>> = {
  bench: 'barbell', incline: 'barbell', ohp: 'barbell', row: 'barbell', squat: 'barbell', hinge: 'barbell', skull: 'barbell', thrust: 'barbell', curl: 'dumbbell',
  lateral: 'dumbbell', front: 'dumbbell', rearfly: 'dumbbell', goblet: 'dumbbell', lunge: 'dumbbell', shrug: 'dumbbell', overhead: 'dumbbell', fly: 'cable', pushdown: 'cable', pulldown: 'cable',
}
/** Moves whose weight can be a bar or a pair of dumbbells, whichever the name says. */
const EITHER = new Set<Move>(['bench', 'incline', 'ohp', 'seatedpress', 'row', 'hinge', 'curl', 'lunge', 'squat', 'shrug', 'front', 'skull', 'overhead', 'calf', 'fly'])

const CABLE = new Set<Move>(['curl', 'lateral', 'front', 'rearfly', 'fly', 'row', 'overhead'])

/** Exercises the figure would show wrongly. A wrong demonstration is worse than none, so these show the muscles instead. */
const NOT_SHOWN =
  /stretch|cat-cow|rotation|foam|mobility|yoga|swim|dead ?bug|bird ?dog|side plank|ab wheel|rollout|russian|pallof|face ?pull|upright row|inverted|chest[- ]supported|straight[- ]arm|pullover|kickback|lying leg curl|nordic|seated calf|glute bridge|wall sit|back extension|step[- ]?up|cable crunch|landmine|preacher|concentration|incline.*curl|sled|burpee|mountain climber|one[- ]arm|single[- ](arm|leg)/

export function moveFor(name: string): { move: Move; hold: Hold } | null {
  const n = name.trim().toLowerCase()
  if (!n || NOT_SHOWN.test(n)) return null
  const rule = RULES.find(([re]) => re.test(n))
  if (!rule) return null
  const move = rule[1]
  let hold: Hold = rule[2] ?? HOLD[move] ?? 'none'
  if (/cable/.test(n) && CABLE.has(move)) hold = 'cable'
  if (EITHER.has(move)) {
    if (/dumb ?bell|\bdb\b|arnold|hammer|kettlebell|डम्बल|डंबल/.test(n)) hold = 'dumbbell'
    else if (/barbell|\bbb\b|ez[- ]?bar|बारबेल/.test(n)) hold = 'barbell'
  }
  if (/body ?weight|hack|\bair\b|jump/.test(n)) hold = 'none'
  return { move, hold }
}
