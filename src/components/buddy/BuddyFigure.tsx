import type { BuddyPose } from '@/lib/buddy'

/**
 * Rafey as a big-head cartoon: tight black curls, stubble, warm brown skin, black V-neck,
 * pleated black dhoti pants, a band on each wrist and white sneakers. Arms, legs and head
 * are separate groups so the poses in index.css (.buddy[data-pose=…]) can move them.
 */

const SKIN = '#d6a07a'
const SKIN_SHADE = '#bb8560'
const HAIR = '#151010'
const CLOTH = '#141414'
const CLOTH_FOLD = '#2b2b2b'

// Curls around the crown, laid out on an arc so the hair reads as a halo of ringlets.
const CURLS = Array.from({ length: 13 }, (_, i) => {
  const a = Math.PI * (1.02 + (i / 12) * 0.96)
  return { x: 70 + Math.cos(a) * 33, y: 50 + Math.sin(a) * 30, r: i % 2 ? 9.5 : 10.5 }
})
const TOP_CURLS = [
  { x: 52, y: 20, r: 9 },
  { x: 64, y: 16, r: 9.5 },
  { x: 77, y: 16, r: 9.5 },
  { x: 89, y: 21, r: 9 },
  { x: 58, y: 27, r: 8 },
  { x: 71, y: 25, r: 8.5 },
  { x: 83, y: 27, r: 8 },
]

function Arm({ side }: { side: 'a' | 'b' }) {
  const x = side === 'a' ? 39 : 101
  return (
    <g className={`buddy-arm${side.toUpperCase()}`}>
      {/* sleeve, arm, wrist band, hand */}
      <rect x={x - 11} y={97} width={22} height={21} rx={9} fill={CLOTH} />
      <rect x={x - 8.5} y={113} width={17} height={14} rx={8} fill={SKIN} />
      <rect x={x - 7} y={120} width={14} height={17} rx={6.5} fill={SKIN} />
      <path d={`M${x - 4} ${118} q4 3 8 0`} stroke={SKIN_SHADE} strokeWidth={1.1} fill="none" strokeLinecap="round" />
      <rect x={x - 7.5} y={131} width={15} height={5} rx={2} fill="#0b0b0b" />
      {side === 'b' && <circle cx={x} cy={133.5} r={3.2} fill="#c9ccd1" stroke="#0b0b0b" strokeWidth={1} />}
      <circle cx={x} cy={141} r={6.8} fill={SKIN} />
      <path d={`M${x - 3} ${139} q3 -2 6 0`} stroke={SKIN_SHADE} strokeWidth={1.2} fill="none" strokeLinecap="round" />
    </g>
  )
}

function Leg({ side }: { side: 'a' | 'b' }) {
  const d =
    side === 'a'
      ? 'M45 140 C26 156 27 180 47 190 C49 192 50 194 51 196 L65 196 C65 193 66 191 67 189 C73 176 73 158 70 142 Z'
      : 'M95 140 C114 156 113 180 93 190 C91 192 90 194 89 196 L75 196 C75 193 74 191 73 189 C67 176 67 158 70 142 Z'
  const shoe = side === 'a' ? 45 : 71
  return (
    <g className={`buddy-leg${side.toUpperCase()}`}>
      <path d={d} fill={CLOTH} />
      <path
        d={side === 'a' ? 'M46 152 Q38 166 48 184 M56 150 Q50 168 57 188 M64 150 Q64 168 62 186' : 'M94 152 Q102 166 92 184 M84 150 Q90 168 83 188 M76 150 Q76 168 78 186'}
        stroke={CLOTH_FOLD}
        strokeWidth={1.6}
        fill="none"
        strokeLinecap="round"
      />
      <rect x={shoe + 3} y={188} width={18} height={6} rx={3} fill="#1f1f1f" />
      <rect x={shoe} y={193} width={24} height={12} rx={6} fill="#f7f7f5" />
      <rect x={shoe} y={201} width={24} height={4} rx={2} fill="#d6d6d2" />
    </g>
  )
}

function Mouth({ pose }: { pose: BuddyPose }) {
  if (pose === 'cheer' || pose === 'dance')
    return (
      <g>
        <path d="M60 79 Q70 94 80 79 Z" fill="#5a1e16" />
        <path d="M64 86 Q70 91 76 86 Q70 88 64 86 Z" fill="#d9675a" />
        <path d="M61 79.5 L79 79.5" stroke="#fff" strokeWidth={2} strokeLinecap="round" />
      </g>
    )
  if (pose === 'sleepy') return <ellipse cx={70} cy={82} rx={4} ry={5} fill="#4a1a13" />
  if (pose === 'watch') return <path d="M65 82 Q70 84 75 82" stroke="#3b1d14" strokeWidth={2.2} fill="none" strokeLinecap="round" />
  return <path d="M61 79 Q70 87 79 79" stroke="#3b1d14" strokeWidth={2.4} fill="none" strokeLinecap="round" />
}

function Eyes({ pose }: { pose: BuddyPose }) {
  if (pose === 'sleepy')
    return (
      <g stroke="#1b120d" strokeWidth={2.2} fill="none" strokeLinecap="round">
        <path d="M54 62 Q58 65 62 62" />
        <path d="M78 62 Q82 65 86 62" />
      </g>
    )
  const dy = pose === 'watch' ? 2.5 : 0
  return (
    <g className="buddy-eyes">
      <ellipse cx={58} cy={61 + dy} rx={3.7} ry={pose === 'watch' ? 3 : 4.5} fill="#1b120d" />
      <ellipse cx={82} cy={61 + dy} rx={3.7} ry={pose === 'watch' ? 3 : 4.5} fill="#1b120d" />
      <circle cx={59.3} cy={59.6 + dy} r={1.3} fill="#fff" />
      <circle cx={83.3} cy={59.6 + dy} r={1.3} fill="#fff" />
    </g>
  )
}

export function BuddyFigure({ pose, className }: { pose: BuddyPose; className?: string }) {
  return (
    <svg viewBox="0 0 140 216" className={`buddy ${className ?? ''}`} data-pose={pose} role="img" aria-label="Rafey cartoon">
      <ellipse cx={70} cy={208} rx={34} ry={5} fill="rgba(0,0,0,0.28)" className="buddy-shadow" />
      <g className="buddy-body">
        <Leg side="a" />
        <Leg side="b" />
        {/* dhoti waist */}
        <path d="M42 132 Q70 127 98 132 L99 147 Q70 153 41 147 Z" fill={CLOTH} />
        <path d="M54 136 L52 148 M70 134 L70 150 M86 136 L88 148" stroke={CLOTH_FOLD} strokeWidth={1.4} strokeLinecap="round" />
        {/* arm behind for the "watch" pose sits under the torso via order */}
        <Arm side="a" />
        {/* neck and V-neck tee */}
        <rect x={62} y={84} width={16} height={16} rx={4} fill={SKIN_SHADE} />
        <path d="M31 103 Q70 88 109 103 L102 138 Q70 144 38 138 Z" fill={CLOTH} />
        <path d="M60 96 L70 111 L80 96 Z" fill={SKIN_SHADE} />
        <path d="M59 95.5 L70 112 L81 95.5" stroke="#262626" strokeWidth={2} fill="none" strokeLinejoin="round" />
        <path d="M84 106 h6 v3" stroke="#3a3a3a" strokeWidth={1} fill="none" />
        <Arm side="b" />
        <g className="buddy-head">
          {/* ears, face */}
          <ellipse cx={37} cy={63} rx={6} ry={8} fill={SKIN_SHADE} />
          <ellipse cx={103} cy={63} rx={6} ry={8} fill={SKIN_SHADE} />
          <ellipse cx={70} cy={58} rx={33} ry={35} fill={SKIN} />
          {/* stubble along the jaw and a light moustache */}
          <path d="M39 64 Q41 93 70 96 Q99 93 101 64 Q97 85 70 87 Q43 85 39 64 Z" fill="#3a2a22" opacity={0.28} />
          <path d="M59 76.5 Q70 71.5 81 76.5 Q70 78.5 59 76.5 Z" fill="#3a2a22" opacity={0.38} />
          <circle cx={50} cy={73} r={5} fill="#e8806a" opacity={0.2} />
          <circle cx={90} cy={73} r={5} fill="#e8806a" opacity={0.2} />
          {/* hair: a crown of tight curls */}
          <ellipse cx={70} cy={30} rx={32} ry={15} fill={HAIR} />
          {CURLS.map((c, i) => (
            <circle key={i} cx={c.x} cy={c.y} r={c.r} fill={HAIR} />
          ))}
          {TOP_CURLS.map((c, i) => (
            <circle key={`t${i}`} cx={c.x} cy={c.y} r={c.r} fill={HAIR} />
          ))}
          {[...CURLS, ...TOP_CURLS].map((c, i) => (
            <path
              key={`h${i}`}
              d={`M${c.x - c.r * 0.45} ${c.y - c.r * 0.1} a${c.r * 0.45} ${c.r * 0.45} 0 0 1 ${c.r * 0.8} ${-c.r * 0.2}`}
              stroke="#3d3330"
              strokeWidth={1.3}
              fill="none"
              strokeLinecap="round"
            />
          ))}
          {/* brows, eyes, nose, mouth */}
          <path d="M51 52 Q58 47.5 65 51" stroke={HAIR} strokeWidth={3.6} fill="none" strokeLinecap="round" />
          <path d="M75 51 Q82 47.5 89 52" stroke={HAIR} strokeWidth={3.6} fill="none" strokeLinecap="round" />
          <Eyes pose={pose} />
          <path d="M70 63 Q66.5 71 69.5 73 Q72 73.6 74 72" stroke={SKIN_SHADE} strokeWidth={2} fill="none" strokeLinecap="round" />
          <Mouth pose={pose} />
        </g>
      </g>
    </svg>
  )
}
