# Schema

### banned_ips
- `ip TEXT PRIMARY KEY`
- `reason TEXT`
- `created_at TEXT NOT NULL`

### IP ban API
- `GET /api/admin/banned-ips` lists banned IP records with `ip`, `reason`, and `created_at`.
- `POST /api/admin/banned-ips` accepts `{ ip, reason }` and creates or updates a ban.
- `DELETE /api/admin/banned-ips/:ip` removes a ban for the given IP.
