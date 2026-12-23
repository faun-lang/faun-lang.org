# A checkout of Faun to show instead of the one flake.lock pins
faun := ""

# List the recipes
[private]
default:
    @just --list --unsorted

# Build the site in public/
site base_url="https://faun-lang.org": (zola "build --force --base-url " + base_url)

# Serve the site until interrupted, as in `just faun=../faun serve`
serve port="3000": (zola "serve --base-url / --no-port-append --port " + port)

# Run Zola in the flake's shell, once build.py has written what it reads
[private]
zola arguments:
    nix develop {{ if faun == "" { "" } else { "--no-write-lock-file --override-input faun '" + faun + "'" } }} \
        --command bash -ec 'python3 -B build.py && zola {{ arguments }}'

# Format everything
fmt:
    just --fmt
    nixfmt flake.nix

# Check formatting
check:
    just --fmt --check
    nixfmt --check flake.nix
