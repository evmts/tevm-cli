#!/bin/sh
set -eu

# grep reports no matches with status 1. A scan error must stop the job.
require_absent() {
    if grep -rlF -- "$@"; then
        echo "Unexpected reference to $1" >&2
        exit 1
    else
        status=$?
        if [ "$status" -ne 1 ]; then
            exit "$status"
        fi
    fi
}

release=.github/workflows/release.yml
test -s "$release"
grep -F 'id-token: write' "$release" >/dev/null
require_absent 'registry-url:' "$release"
require_absent 'NPM_TOKEN' "$release"
require_absent 'utils.tevm.sh' docs/ README.md
