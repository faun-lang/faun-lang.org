{
  inputs.nixpkgs.url = "github:nixos/nixpkgs/nixos-26.11";
  # Zola 0.22: 0.23, in 26.11, drops the macros the templates use.
  inputs.zola.url = "github:nixos/nixpkgs/nixos-26.05";
  # What the site shows.
  inputs.faun = {
    url = "github:faun-lang/faun";
    flake = false;
  };
  inputs.tree-sitter-faun = {
    url = "github:faun-lang/tree-sitter-faun";
    inputs.nixpkgs.follows = "nixpkgs";
  };
  inputs.benchmarks = {
    url = "github:faun-lang/benchmarks";
    flake = false;
  };

  outputs =
    {
      self,
      nixpkgs,
      zola,
      faun,
      tree-sitter-faun,
      benchmarks,
    }:
    let
      forAllSystems = nixpkgs.lib.genAttrs [
        "x86_64-linux"
        "aarch64-linux"
        "aarch64-darwin"
      ];
      # A checkout with uncommitted changes has no revision to link to.
      revision = faun.rev or "main";
      home = "https://faun-lang.org/";
    in
    {
      packages = forAllSystems (
        system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
          # What building any of Faun's crates takes. Its tests are its own
          # repo's to run.
          crate = {
            version = faun.shortRev or "unknown";
            src = faun;
            cargoLock.lockFile = "${faun}/Cargo.lock";
            doCheck = false;
          };
          compiler = pkgs.rustPlatform.buildRustPackage (
            crate
            // {
              pname = "faun";
              # zstd-sys links the system's zstd, which it finds by pkg-config.
              nativeBuildInputs = [ pkgs.pkg-config ];
              buildInputs = [ pkgs.zstd ];
            }
          );
        in
        {
          # It compiles the code in the pages.
          inherit compiler;
          # The compiler that the playground downloads. It is compressed here,
          # because not every server compresses WebAssembly.
          playground = pkgs.rustPlatform.buildRustPackage (
            crate
            // {
              pname = "faun-playground";
              nativeBuildInputs = [ pkgs.lld ];
              buildPhase = ''
                cargo build --offline --profile playground -p faun-playground \
                  --target wasm32-unknown-unknown -j $NIX_BUILD_CORES
              '';
              installPhase = ''
                gzip -9 --no-name -c target/wasm32-unknown-unknown/playground/faun_playground.wasm > $out
              '';
            }
          );
          # The pages of the standard library and of the targets' hosts, as
          # their own compiler writes them.
          library-docs = pkgs.runCommand "library-docs" { } ''
            export FAUN_LIBRARY=${faun}/library
            hosts=()
            for host in $FAUN_LIBRARY/targets/*/host.fn; do
              hosts+=(--target "$(basename "$(dirname "$host")")" "$host")
            done
            document() {
              ${compiler}/bin/faun docs -o "$out/$1" --home-url ${home} \
                --source-url "https://github.com/faun-lang/faun/blob/${revision}/$2" "''${@:3}"
            }
            document library library $FAUN_LIBRARY/faun.fn
            document host library/targets "''${hosts[@]}"
            # The link home keeps its name, and stays on whatever serves the site.
            find $out -name '*.html' -exec sed -i 's|href="${home}"|href="/"|' {} +
            # Each page of the library's own host leads to the same one in the
            # reference of every host, and each of the library's old addresses
            # under `/std/` to its new one.
            move() {
              (cd "$1" && find . -name '*.html' -printf '%P\n') | while read -r page; do
                mkdir -p "$(dirname "$2/$page")"
                substitute ${./moved.html} "$2/$page" --replace-fail @page@ "$3''${page%index.html}"
              done
            }
            move $out/library $out/std /library/
            move $out/library/host $out/library/host /host/
          '';
        }
      );

      devShells = forAllSystems (
        system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
        in
        {
          default = pkgs.mkShell {
            packages = [
              zola.legacyPackages.${system}.zola
              (pkgs.python3.withPackages (python: [ python.tree-sitter ]))
              self.packages.${system}.compiler
              pkgs.just
              pkgs.nixfmt
            ];
            # The benchmarks' scripts, which build.py imports.
            PYTHONPATH = benchmarks;
            GRAMMARS = pkgs.linkFarm "grammars" {
              faun = tree-sitter-faun.packages.${system}.default;
            };
            FAUN = faun;
            FAUN_REVISION = revision;
            LIBRARY_DOCS = self.packages.${system}.library-docs;
            PLAYGROUND = self.packages.${system}.playground;
          };
        }
      );
    };
}
