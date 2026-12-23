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
          std-docs = nixpkgs.legacyPackages.${system}.runCommand "std-docs" { } ''
            FAUN_STD=${faun}/std ${compiler}/bin/faun docs ${faun}/std/std.fn -o $out \
              --source-url https://github.com/faun-lang/faun/blob/${revision}/std --home-url ${home}
            # The link home keeps its name, and stays on whatever serves the site.
            find $out -name '*.html' -exec sed -i 's|href="${home}"|href="/"|' {} +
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
            ]
            # What history.py counts with.
            ++ pkgs.lib.optional pkgs.stdenv.hostPlatform.isLinux pkgs.valgrind;
            # The benchmarks' tool that measures memory is built as they build it.
            hardeningDisable = [ "all" ];
            # The benchmarks' scripts, which build.py and history.py import.
            PYTHONPATH = benchmarks;
            GRAMMARS = pkgs.linkFarm "grammars" {
              faun = tree-sitter-faun.packages.${system}.default;
            };
            FAUN = faun;
            FAUN_REVISION = revision;
            STD_DOCS = self.packages.${system}.std-docs;
          };
        }
      );
    };
}
