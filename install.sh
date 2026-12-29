#!/usr/bin/env bash
# Installs the casa-alameda command, or updates it:
#
#   curl -fsSL https://raw.githubusercontent.com/marinoscar/casa-alameda/main/install.sh | bash
#
# It goes into ~/.casa-alameda/app, with a short command in ~/.local/bin. No sudo.
# Put variables before `bash`, not before `curl`:
#   INSTALL_REF        branch, tag or commit to install (main)
#   INSTALL_SRC        a local clone to install from, in place of GitHub
#   INSTALL_BIN_DIR    where the command goes (~/.local/bin)
#   INSTALL_UNINSTALL  1 removes the tool; servers, backups and databases stay
set -euo pipefail

main() {
  local home="${CASA_HOME:-$HOME/.casa-alameda}" bin="${INSTALL_BIN_DIR:-$HOME/.local/bin}" ref="${INSTALL_REF:-main}"
  local app="$home/app" command="$bin/casa-alameda" mark='# casa-alameda launcher'
  say() { printf '%s\n' "$*"; }
  die() { printf 'install: %s\n' "$*" >&2; exit 1; }

  if [[ -e "$command" || -L "$command" ]] && ! grep -qsF "$mark" "$command"; then die "$command exists and is not ours. Move it away, or set INSTALL_BIN_DIR."; fi
  if [[ "${INSTALL_UNINSTALL:-}" == 1 ]]; then
    rm -rf "$app" "$app".new.* "$app".old
    rm -f "$command"
    say "Removed casa-alameda. Your servers in $home and your databases are still there."
    return
  fi

  case "$(uname -s)" in Linux | Darwin) ;; *) die "this works on Linux and macOS. On Windows, use WSL." ;; esac
  command -v node >/dev/null || die "Node 22 or later is needed: https://nodejs.org"
  command -v npm >/dev/null || die "npm is needed. It comes with Node."
  [[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ]] || die "Node 22 or later is needed; this is $(node -v)."

  mkdir -p "$home" "$bin"
  chmod 700 "$home"
  new="$(mktemp -d "$app.new.XXXXXX")" # not local: the trap needs it
  trap 'rm -rf "$new"' EXIT
  if [[ -n "${INSTALL_SRC:-}" ]]; then
    git -C "$INSTALL_SRC" archive HEAD | tar -xf - -C "$new"
    ref="$(git -C "$INSTALL_SRC" rev-parse --short HEAD)"
  else
    command -v curl >/dev/null || die "curl is needed."
    curl -fsSL "https://codeload.github.com/marinoscar/casa-alameda/tar.gz/$ref" | tar -xzf - -C "$new" --strip-components 1 || die "$ref could not be downloaded."
  fi
  (cd "$new" && npm_config_update_notifier=false npm ci --omit=dev --ignore-scripts --no-audit --no-fund --loglevel=error >/dev/null) || die "the packages could not be installed. The version you had still works."
  local before='' now
  [[ -f "$app/casa-alameda.mjs" ]] && before="$(node "$app/casa-alameda.mjs" --version 2>/dev/null || true)"
  now="$(node "$new/casa-alameda.mjs" --version)" || die "the new version does not start. The version you had still works."
  printf '%s\n' "$ref" "$bin" >"$new/.installed"

  # The old version stays until the new one is in its place
  rm -rf "$app.old"
  [[ -d "$app" ]] && mv "$app" "$app.old"
  mv "$new" "$app" || { [[ -d "$app.old" ]] && mv "$app.old" "$app"; die "the new version could not be put in place."; }
  rm -rf "$app.old"
  printf '#!/bin/sh\n%s\nexec "%s" "%s" "$@"\n' "$mark" "$(command -v node)" "$app/casa-alameda.mjs" >"$command.$$"
  chmod 755 "$command.$$"
  mv "$command.$$" "$command"

  if [[ -n "$before" ]]; then say "Updated: $before -> $now"; else say "Installed: $now"; fi
  command -v psql >/dev/null || say "The PostgreSQL client is missing. Install it: $([[ "$(uname -s)" == Darwin ]] && echo 'brew install libpq && brew link --force libpq' || echo 'sudo apt install postgresql-client, or the package of your system')"
  case ":$PATH:" in
    *":$bin:"*) say "Start it with: casa-alameda" ;;
    *) say "Add this line to your shell profile, then open a new terminal:"; say "  export PATH=\"$bin:\$PATH\"" ;;
  esac
}
main # last line: a download that was cut off runs nothing
