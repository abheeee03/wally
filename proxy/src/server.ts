import { existsSync, readFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { resolve } from 'node:path'

import { handleRequest } from './handler.js'
import { getEnvFromProcess } from './lib/http.js'

function loadLocalEnvFile(): void {
  const candidates = ['.env.local', '.env']
  for (const filename of candidates) {
    const filePath = resolve(process.cwd(), filename)
    if (!existsSync(filePath)) continue
    const content = readFileSync(filePath, 'utf8')
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim()
      if (!line || line.startsWith('#')) continue
      const eqIdx = line.indexOf('=')
      if (eqIdx <= 0) continue
      const key = line.slice(0, eqIdx).trim()
      const value = line.slice(eqIdx + 1).trim().replace(/^(['"])(.*)\1$/, '$2')
      if (!(key in process.env)) {
        process.env[key] = value
      }
    }
  }
}

async function readIncomingBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
  }
  return Buffer.concat(chunks)
}

async function toWebRequest(req: IncomingMessage, port: number): Promise<Request> {
  const host = req.headers.host ?? `localhost:${port}`
  const url = `http://${host}${req.url ?? '/'}`
  const method = req.method ?? 'GET'
  const headers = new Headers()

  for (const [key, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) {
      for (const item of value) headers.append(key, item)
    } else if (value !== undefined) {
      headers.set(key, value)
    }
  }

  const hasBody = method !== 'GET' && method !== 'HEAD'
  const bodyBuffer = hasBody ? await readIncomingBody(req) : undefined

  const init: RequestInit = {
    method,
    headers,
  }
  if (bodyBuffer && bodyBuffer.length > 0) {
    init.body = new Uint8Array(bodyBuffer)
  }

  return new Request(url, init)
}

async function sendWebResponse(res: ServerResponse, webResponse: Response): Promise<void> {
  res.statusCode = webResponse.status
  webResponse.headers.forEach((value, key) => {
    res.setHeader(key, value)
  })
  const arrayBuffer = await webResponse.arrayBuffer()
  res.end(Buffer.from(arrayBuffer))
}

loadLocalEnvFile()
const port = Number(process.env.PORT ?? 8787)

const server = createServer(async (req, res) => {
  try {
    const webRequest = await toWebRequest(req, port)
    const webResponse = await handleRequest(webRequest, getEnvFromProcess())
    await sendWebResponse(res, webResponse)
  } catch (err) {
    console.error('Local server error:', err)
    res.statusCode = 500
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ error: 'Internal server error' }))
  }
})

server.listen(port, '0.0.0.0', () => {
  console.log(`wally-proxy listening on http://localhost:${port}`)
})
