import * as T from 'three'
import type { Piece } from '~/lib/cabinet'

// The long dimension of each object in a 200-unit tile, measured
// before the in-plane rotation. The box is ruled in 0.25 mm divisions.
const lengths: Record<Piece, number> = {
  lock: 175,
  snowflake: 180,
  'watch-movement': 178,
  'qingming-scroll': 162,
  'typhoon-eye': 175,
}
// The old placements are distinct from today's stands. The key had
// turned a little sideways; the coin and the balance leaned back.
// Foreshorten just one axis and retain the full measured diameter.
export function traceSize(id: Piece, span: number) {
  const half = (100 * span) / lengths[id]
  const turn = id === 'lock' ? 36 : 0
  const lean = id === 'qingming-scroll' ? 31 : id === 'watch-movement' ? 22 : 0
  return new T.Vector2(half * Math.cos(T.MathUtils.degToRad(turn)), half * Math.cos(T.MathUtils.degToRad(lean)))
}

// What the light couldn't reach. Each path is an original outline on
// a 200 × 200 square. Whitespace around it lets us sample a soft penumbra
// without leaking from the neighbouring square in the atlas.
export function traces() {
  const canvas = document.createElement('canvas')
  canvas.width = 4 * 256
  canvas.height = 3 * 256
  const g = canvas.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.fillStyle = g.strokeStyle = '#fff'
  g.lineJoin = g.lineCap = 'round'
  const begin = (index: number, angle = 0) => {
    g.setTransform(1.28, 0, 0, 1.28, 256 * (index % 4) + 128, 256 * Math.floor(index / 4) + 128)
    g.rotate(angle)
    g.translate(-100, -100)
  }
  const shape = (s: string) => g.fill(new Path2D(s), 'evenodd')
  const line = (s: string, width: number) => {
    g.lineWidth = width
    g.stroke(new Path2D(s))
  }

  begin(0, 0.73)
  shape(
    'M23 74 Q18 76 15 94 L15 108 Q20 128 31 130 L53 132 Q78 130 84 113 L184 113 L190 102 L179 90 L168 98 L156 86 L145 95 L135 84 L123 94 L110 86 L94 86 L92 80 L78 80 Q58 59 23 74 Z M32 86 Q23 100 33 116 Q44 122 48 115 L48 86 Q40 80 32 86 Z',
  )
  begin(1, -0.09)
  g.fillRect(10, 69, 180, 62)
  begin(2, 0.12)
  line('M178 100 A78 78 0 1 1 22 100 A78 78 0 1 1 178 100', 15)
  line('M100 22 L100 100 L33 139 M100 100 L167 139', 13)
  for (let i = 0; i < 12; i++) {
    begin(2, 0.12 + (i * Math.PI) / 6)
    g.fillRect(92, 11, 16, 15)
  }
  begin(2, 0.12)
  shape('M100 100 m-22 0a22 22 0 1 0 44 0a22 22 0 1 0 -44 0')
  begin(3, 0.1)
  shape('M181 100 A81 81 0 1 1 19 100 A81 81 0 1 1 181 100 M80 80 h40 v40 h-40 Z')
  begin(4, 0.047)
  shape('M61 16 Q80 10 98 15 Q114 8 140 18 L105 68 Q99 73 93 67 Z')
  line('M100 62 L100 127', 6)
  g.fillRect(92, 117, 16, 70)

  // A small pair of scissors. The two bows are pierced all the way through.
  begin(5, -0.45)
  shape(
    'M89 99 C68 92 78 60 43 54 C14 50 6 94 42 97 Q84 98 98 109 Q124 122 188 122 Q159 109 110 95 Z M26 75 C27 54 63 67 60 81 C57 94 28 89 26 75 Z',
  )
  shape(
    'M88 102 C66 111 78 137 45 143 C14 148 8 109 41 105 L68 104 L103 91 Q154 78 188 80 Q129 99 98 109 Z M28 124 C28 108 63 111 60 120 C60 138 26 143 28 124 Z',
  )

  // A molar, then a worker bee with wings, legs and antennae.
  begin(6, 0.13)
  shape(
    'M99 28 Q126 11 147 27 C173 42 157 87 148 102 Q139 121 146 166 Q141 189 131 174 C117 151 114 111 98 109 C78 111 82 171 62 182 Q49 188 52 158 Q58 116 44 93 C21 29 57 8 99 28',
  )
  begin(7, -0.58)
  shape('M84 85 C66 4 4 9 11 42 C17 73 60 74 84 85 Z')
  shape('M116 85 C136 5 196 9 188 42 C181 73 140 74 116 85 Z')
  shape('M80 87 C10 75 16 115 38 113 Q61 109 80 91 L120 91 Q139 109 162 113 C184 115 190 75 120 87 Z')
  shape('M100 26 Q74 26 85 56 Q62 73 84 102 C57 147 93 164 100 181 Q142 140 116 102 Q138 73 115 56 Q126 26 100 26 Z')
  line('M88 42 Q87 25 75 12 M112 42 Q113 25 125 12 M81 93 L53 119 L42 142 M119 93 L147 119 L158 142', 6)

  // Incandescent bulb, a ginkgo leaf, a tuning fork and a blade fuse.
  begin(8, 0.748)
  shape('M100 12 C53 12 27 56 56 96 Q74 116 74 130 L126 130 Q126 116 144 96 C173 56 147 12 100 12 Z')
  for (let i = 0; i < 4; i++) line('M75 ' + (135 + i * 10) + ' l50 -7', 7)
  shape('M80 163 h40 l-9 17 h-22 Z')
  begin(9, -0.66)
  shape(
    'M99 138 C85 92 44 118 12 67 L21 67 L19 56 L29 56 L30 46 L42 45 L40 38 L49 39 L53 29 Q76 20 88 23 L100 71 L108 19 L130 24 L130 31 L145 31 L145 36 L156 37 L156 44 L170 47 L167 56 L181 55 L177 65 L188 67 Q167 101 132 108 Q110 114 99 138 Z',
  )
  line('M101 121 Q94 158 107 182', 8)
  begin(10, 1.23)
  line('M70 15 L70 103 C70 143 130 143 130 103 L130 15 M100 135 L100 178', 13)
  line('M100 173 L100 181', 21)
  begin(11, 0.17)
  shape(
    'M18 27 H182 V49 H173 V114 H158 V161 L151 175 H131 L124 161 V114 H76 V161 L69 175 H49 L42 161 V114 H27 V49 H18 Z M42 44 h27 v10 H42 Z M131 44 h27 v10 h-27 Z',
  )

  const atlas = new T.CanvasTexture(canvas)
  atlas.flipY = false
  atlas.minFilter = T.LinearMipmapLinearFilter
  return atlas
}
