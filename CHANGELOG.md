# Changelog

All notable changes to this extension are documented in this file.

## [0.2.0] - 2026-12-20

- Added `/run`: start `omp` directly in a new VS Code integrated terminal tab, without tmux.
- `/run` splits a leading `/ponytail ...` line from the prompt body and passes them to `omp` as separate messages.
- New setting `ompTerminalLauncher.binaryPath` with auto-detection of `omp` (`PATH`, `~/.local/bin`, `~/.bun/bin`, `/usr/local/bin`).
- Prompt files are allowed inside the home directory or an open workspace folder.
- Added icon, Marketplace metadata, README and MIT license.

## [0.1.0] - 2026-12-20

- Initial version: `/attach` URI and **OMP: Attach to tmux session** command.
