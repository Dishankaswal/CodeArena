import { createServer } from 'node:http'

export async function startLocalHttpStub(handler) {
  const server = createServer(async (request, response) => {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    const body = Buffer.concat(chunks).toString('utf8')
    try {
      await handler(request, response, body)
      if (!response.writableEnded) {
        response.writeHead(500, { 'content-type': 'application/json' })
        response.end('{"error":"Local stub did not complete a response"}')
      }
    } catch {
      if (!response.writableEnded) {
        response.writeHead(500, { 'content-type': 'application/json' })
        response.end('{"error":"Local stub rejected the request"}')
      }
    }
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    async close() {
      server.closeAllConnections()
      server.closeIdleConnections()
      await new Promise(resolve => server.close(resolve))
    },
  }
}
