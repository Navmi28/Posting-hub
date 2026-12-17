import app from '../dist/server/index.js'

export default {
  fetch(request) {
    const url = new URL('/read', request.url)
    return app.fetch(new Request(url, request))
  },
}
