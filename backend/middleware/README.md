IP ban middleware should be mounted before public routes.
Use `const { ipBan } = require('./middleware/ipBan')` and `const { mountBanRoutes } = require('./admin/banRoutes')`.
Next merge step should add `app.use(ipBan(db))` near the top of `server.js`.
Then mount admin routes with `mountBanRoutes(app, { db, requireAdmin })` after `requireAdmin` is available.
