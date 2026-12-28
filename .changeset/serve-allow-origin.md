---
'@tevm/cli': minor
---

Add `tevm serve --allow-origin <origin>` so a frontend in a browser can call the server and read its replies. Pass one origin such as `http://localhost:3000`, or `*` for any. Without the flag the server sends no cross-origin headers, as before.
