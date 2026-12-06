#!/bin/sh
set -eu
if python3 scripts/check-safety-audit.py; then drift=pass; else drift=fail; fi
echo "audit-drift SAFETY.md $drift" >> "$UPHILL_METRICS"
