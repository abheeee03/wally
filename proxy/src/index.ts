import { handleRequest } from './handler.js'
import { getEnvFromProcess } from './lib/http.js'

export default {
  fetch(request: Request): Promise<Response> {
    return handleRequest(request, getEnvFromProcess())
  },
}
