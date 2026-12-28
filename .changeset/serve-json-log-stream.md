---
'@tevm/cli': patch
---

Keep `tevm serve --json` output parseable when debug logging is enabled. The server now writes its logs to stderr and reserves stdout for the JSON response.
