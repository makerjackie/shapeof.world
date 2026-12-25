import { bare, flesh, grow, skin, unpack, type Flesh, type Facts, type Look, type Part } from './molecules'
import { outside } from './vessel'

/** Grow a skin around `group` of a file (only the parts whose name fits `only`), or just read what a builder wrote down about it. */
export type Job = { url: string; group: string; only?: string; look?: Look; whole?: boolean; copies?: number[][] } | { vessel: number; url?: undefined }
export type Done = { id: number; flesh?: Flesh; facts?: Facts; error?: string }
const files = new Map<string, Promise<Part[]>>()
self.onmessage = async ({ data: { id, job } }: MessageEvent<{ id: number; job: Job }>) => {
  const tell = (done: Done, move: Transferable[] = []) => (self as unknown as Worker).postMessage(done, move)
  try {
    if (job.url === undefined) { const into = bare(); skin([-118, -37, -15, 128, 37, 3], { step: job.vessel, blur: 0.01, level: 1, form: outside }, into)
      for (let i = 0; i < into.at.length; i += 3) { const [x, y, z] = into.at.slice(i, i + 3), h = 0.4, g = [outside(x + h, y, z) - outside(x - h, y, z), outside(x, y + h, z) - outside(x, y - h, z), outside(x, y, z + h) - outside(x, y, z - h)], l = -(Math.hypot(...g) || 1); g.forEach((v, k) => { into.out[i + k] = v / l }); into.open[i / 3] = 1 }
      const made = flesh(into, true); tell({ id, flesh: made }, [made.at.buffer, made.out.buffer, made.marks.buffer, made.index.buffer]); return }
    const { url } = job; if (!files.has(url)) files.set(url, unpack(url))
    const all = await files.get(url)!, parts = all.filter(p => new RegExp(`^(?:${job.group})$`).test(p.group) && (!job.only || new RegExp(job.only).test(p.name)))
    if (!parts.length) throw new Error(`nothing called ${job.group} ${job.only ?? ''} in ${url}`)
    if (!job.look) { const { copies: _, ...facts } = parts[0]; tell({ id, facts }); return }
    const made = flesh(grow(parts, job.look, job.whole, job.copies)); tell({ id, flesh: made }, [made.at.buffer, made.out.buffer, made.marks.buffer, made.index.buffer])
  } catch (e) { if (job.url) files.delete(job.url); tell({ id, error: String(e) }) }
}
