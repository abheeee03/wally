import { handleRequest } from '../../src/handler.js'
import { getEnvFromProcess } from '../../src/lib/http.js'

export async function POST(request: Request): Promise<Response> {
  return handleRequest(request, getEnvFromProcess())
}

export async function OPTIONS(request: Request): Promise<Response> {
  return handleRequest(request, getEnvFromProcess())
}
