<p align="center">
  <img src="https://github.com/alex-sizow/omp-terminal-launcher/raw/HEAD/resources/icon.png" alt="OMP Terminal Launcher icon" width="128">
</p>

<h1 align="center">OMP Terminal Launcher</h1>

<p align="center"><strong>Open the <a href="https://github.com/can1357/oh-my-pi">oh-my-pi</a> (<code>omp</code>) coding agent in a VS Code integrated terminal with a single <code>vscode://</code> link.</strong></p>

Launch a live, interactive \`omp\` session right inside VS Code from an AI assistant, a script, a task runner or any other automation that can open a URL. The prompt is read from a file, so it can be as long as you like and does not have to be escaped into the URL.

## Features

- **Direct launch, no tmux.** \`/run\` opens a new integrated terminal tab and starts \`omp\` there with your prompt as the initial message(s). Native VS Code scrolling, selection and copy/paste just work.
- **\`/ponytail\` aware.** If the prompt file starts with a \`/ponytail ...\` command line, it is sent first and the rest of the prompt is sent as the next message, so the mode is applied before the task starts.
- **Attach to tmux (optional).** \`/attach\` opens a terminal attached to an existing \`tmux\` session, and the **OMP: Attach to tmux session** command lets you pick one from the Command Palette.
- **Safe prompt paths.** Only prompt files inside your home directory or an open workspace folder are accepted (checked after resolving symlinks).

## Requirements

- VS Code 1.90 or newer.
- [\`omp\`](https://github.com/can1357/oh-my-pi) installed. It is found automatically in \`PATH\`, \`~/.local/bin\`, \`~/.bun/bin\` or \`/usr/local/bin\`; otherwise set \`ompTerminalLauncher.binaryPath\`.
- \`tmux\` only if you use \`/attach\`.

## Usage

### \`/run\` — start omp in a new terminal tab

\`\`\`text
vscode://alex-sizow.omp-terminal-launcher/run?promptFile=<absolute path>&cwd=<folder>&title=<tab title>
\`\`\`

| Parameter    | Required | Description |
| ------------ | -------- | ----------- |
| \`promptFile\` | yes      | Absolute path to a UTF-8 text file with the prompt. Must be inside your home directory or an open workspace. |
| \`cwd\`        | no       | Working directory for \`omp\`. Defaults to the first workspace folder. |
| \`title\`      | no       | Terminal tab title. Defaults to \`omp: <prompt folder name>\`. |

From a shell:

\`\`\`sh
code --open-url "vscode://alex-sizow.omp-terminal-launcher/run?promptFile=$HOME/prompts/fix-login.md&cwd=$HOME/projects/app&title=omp:fix-login"
\`\`\`

Remember to URL-encode parameter values (\`encodeURIComponent\`).

### \`/ponytail\`

If the first non-empty line of the prompt file is a \`/ponytail\` command, for example

\`\`\`text
/ponytail lite

Refactor the login form validation...
\`\`\`

the extension starts \`omp -- "/ponytail lite" "<rest of the prompt>"\`. \`omp\` runs the slash command first and then submits the task, so the two parts are never merged into one message.

### \`/attach\` — attach to an existing tmux session

\`\`\`text
vscode://alex-sizow.omp-terminal-launcher/attach?session=<tmux session>&cwd=<folder>&title=<tab title>
\`\`\`

\`session\` may contain letters, digits, \`.\`, \`_\` and \`-\`. If a terminal with the same title already exists, it is focused instead of opening a new one.

## Settings

| Setting | Default | Description |
| ------- | ------- | ----------- |
| \`ompTerminalLauncher.binaryPath\` | \`""\` | Path to the \`omp\` executable. Empty = auto-detect (\`PATH\`, \`~/.local/bin/omp\`, \`~/.bun/bin/omp\`, \`/usr/local/bin/omp\`). \`~\` is expanded. |

## Security

Any application or web page can ask the OS to open a \`vscode://\` URI, and VS Code asks you to confirm before passing it to an extension. To limit what such a link can do, the extension:

- reads \`promptFile\` only if it is an absolute path to a regular file whose real path (after resolving symlinks and \`..\`) is inside your home directory or an open workspace folder;
- passes the prompt to \`omp\` as process arguments, never through a shell, so prompt text is not interpreted by a shell;
- accepts only simple \`tmux\` session names for \`/attach\`.

The prompt itself is executed by \`omp\` with your permissions, so only open links from sources you trust.

## Development

\`\`\`sh
npm install -g @vscode/vsce
vsce package --no-dependencies
code --install-extension omp-terminal-launcher-0.2.0.vsix
\`\`\`

## License

[MIT](LICENSE) © Aleksandr Sizov
