import { handleRequest } from '../src/handler'
import { getEnvFromProcess } from '../src/lib/http'

export async function GET(request: Request): Promise<Response> {
  return handleRequest(request, getEnvFromProcess())
}

export async function OPTIONS(request: Request): Promise<Response> {
  return handleRequest(request, getEnvFromProcess())
}
