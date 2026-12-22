#!/usr/bin/env bash
# For the build lane only, first on PATH as `podman`. Clickable's image holds a user id that rootless podman on a hosted runner
# cannot map, so podman runs as root there, without the id maps Clickable adds for the rootless kind.
args=()
while [ $# -gt 0 ]; do
  case "$1" in
    --uidmap|--gidmap) shift 2 ;;
    --uidmap=*|--gidmap=*) shift ;;
    *) args+=("$1"); shift ;;
  esac
done
exec sudo -E /usr/bin/podman "${args[@]}"
