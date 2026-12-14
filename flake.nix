{
  description = "Local server for the Lorenz attractor";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixpkgs-unstable";

  outputs = { nixpkgs, ... }: {
    devShells =
      nixpkgs.lib.genAttrs [ "x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin" ]
        (system: {
          default = nixpkgs.legacyPackages.${system}.mkShellNoCC {
            packages = with nixpkgs.legacyPackages.${system}; [
              python3
              cloudflared
            ];
          };
        });
  };
}
