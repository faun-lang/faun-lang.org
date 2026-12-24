{
  inputs.nixpkgs.url = "github:nixos/nixpkgs/nixos-26.11";
  # Zola 0.22: 0.23, in 26.11, drops the macros the templates use.
  inputs.zola.url = "github:nixos/nixpkgs/nixos-26.05";
  # What the site shows.
  inputs.faun.url = "github:faun-lang/faun";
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
      # The standard library's pages, as its own compiler writes them.
      packages = forAllSystems (
        system:
        let
          # A compiler's tests are its own repo's to run.
          compiler = faun.packages.${system}.default.overrideAttrs { doCheck = false; };
        in
        {
          library-docs = nixpkgs.legacyPackages.${system}.runCommand "library-docs" { } ''
            FAUN_LIBRARY=${faun}/library ${compiler}/bin/faun docs ${faun}/library/faun.fn -o $out/library \
              --source-url https://github.com/faun-lang/faun/blob/${revision}/library --home-url ${home}
            cd $out/library
            # The link home keeps its name, and stays on whatever serves the site.
            find . -name '*.html' -exec sed -i 's|href="${home}"|href="/"|' {} +
            # The pages were once at `/std/`, where each address leads to its new one.
            find . -name '*.html' -printf '%P\n' | while read -r page; do
              mkdir -p "$(dirname "$out/std/$page")"
              substitute ${./moved.html} "$out/std/$page" --replace-fail @page@ "/library/''${page%index.html}"
            done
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
            PLAYGROUND = faun.packages.${system}.playground;
          };
        }
      );
    };
}
