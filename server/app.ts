import Fastify from 'fastify'
import { createHash } from 'node:crypto'
import serveStatic from '@fastify/static'
import { z } from 'zod'
import { decisionSchema, runSchema, workspaceSchema } from '../src/lesson/state.ts'
import { GROUPS, VERSION } from '../src/lesson/course.ts'
import { PACKAGE_VERSION, workDecisionSchema, workRunSchema, workshopIds, workshopInfo } from '../src/lesson/workshop.ts'
import { openArchive } from './storage.ts'
import { registerDemoAI } from './demo-ai.ts'

const saveRequest = z.strictObject({
  revision: z.number().int().nonnegative(),
  workspace: workspaceSchema,
  decision: decisionSchema.optional(),
  workshop: workDecisionSchema.optional(),
  e01Handoff: z.boolean().optional(),
  e02Handoff: z.boolean().optional(),
  attempts: z.array(z.union([runSchema, workRunSchema.refine(run =>
    run.version === workshopInfo[run.lesson].version)])).max(8).default([]),
}).refine(data => [data.decision, data.workshop, data.e01Handoff, data.e02Handoff].filter(Boolean).length <= 1)
const params = z.object({ group: z.enum(GROUPS) })
export function instanceId(root: string, file: string) {
  return createHash('sha256').update(JSON.stringify([root, file])).digest('hex').slice(0, 20)
}

export async function makeApp(file: string, root?: string, dev = false) {
  const app = Fastify({ logger: false, bodyLimit: 1024 * 1024 })
  const archive = openArchive(file)
  app.addHook('onClose', async () => archive.close())
  app.addHook('onRequest', async (req, res) => {
    const host = req.headers.host ?? ''
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return res.code(403).send()
    const fromVite = dev && req.headers.origin === 'http://127.0.0.1:5173'
    if (req.headers.origin && !fromVite && req.headers.origin !== 'http://' + host) return res.code(403).send()
    if (req.url.startsWith('/api/')) res.header('Cache-Control', 'no-store')
    if (!dev) {
      res.header('Content-Security-Policy',
        "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; " +
        "img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; object-src 'none'; frame-ancestors 'none'")
    }
  })
  app.setErrorHandler((error, _req, res) => {
    const code = (error as { statusCode?: number }).statusCode ?? 500
    res.code(code).send({ error: code >= 500 ? '本地存档不可用，请检查教师机。' : '请求不完整，请重试。' })
  })
  app.get('/api/ready', async () => ({ version: VERSION, application: PACKAGE_VERSION, instance: root ? instanceId(root, file) : undefined }))
  registerDemoAI(app)
  app.get('/api/classes/:group', async (req, res) => {
    const p = params.safeParse(req.params)
    if (!p.success) return res.code(404).send()
    return archive.read(p.data.group)
  })
  app.get('/api/classes/:group/attempts', async (req, res) => {
    const p = params.safeParse(req.params)
    const q = z.object({
      before: z.coerce.number().int().positive().optional(), lesson: z.enum(workshopIds).optional(),
    }).safeParse(req.query)
    if (!p.success || !q.success) return res.code(400).send()
    return archive.attempts(p.data.group, q.data.before, q.data.lesson)
  })
  app.put('/api/classes/:group', async (req, res) => {
    const p = params.safeParse(req.params)
    const data = saveRequest.safeParse(req.body)
    if (!p.success) return res.code(404).send()
    if (!data.success) return res.code(400).send({ error: '课堂记录格式或版本不匹配。' })
    const { workspace, revision, decision, attempts, workshop, e01Handoff, e02Handoff } = data.data
    const saved = archive.write(p.data.group, revision, workspace, decision, attempts, workshop, e01Handoff, e02Handoff)
    if ('error' in saved) return res.code(saved.status!).send({ error: saved.error })
    return saved
  })
  if (root) {
    await app.register(serveStatic, {
      root, index: 'index.html',
      setHeaders(res, path) {
        if (path.endsWith('index.html')) res.header('Cache-Control', 'no-cache')
      },
    })
  }
  return app
}
