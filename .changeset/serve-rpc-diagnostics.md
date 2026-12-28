---
'@tevm/cli': patch
---

Replace raw RPC payloads in `tevm serve --verbose` with paired request IDs, method names, durations and numeric error codes. JSON mode writes one summary per completed call to stderr and keeps stdout reserved for the startup response.
