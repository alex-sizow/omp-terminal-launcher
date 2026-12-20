'use strict';
const vscode = require('vscode');
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SESSION_RE = /^[a-zA-Z0-9._-]+$/;

function defaultCwd() {
  return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
}

function isExecutableFile(p) {
  try {
    fs.accessSync(p, fs.constants.X_OK);
    return fs.statSync(p).isFile();
  } catch (e) {
    return false;
  }
}

function expandHome(p) {
  if (p === '~') return os.homedir();
  if (p.startsWith('~/') || p.startsWith('~\\')) return path.join(os.homedir(), p.slice(2));
  return p;
}

function findOnPath(name) {
  const dirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  const exts = process.platform === 'win32' ? (process.env.PATHEXT || '.EXE;.CMD;.BAT;.COM').split(';') : [''];
  for (const dir of dirs) {
    for (const ext of exts) {
      const candidate = path.join(dir, name + ext);
      if (isExecutableFile(candidate)) return candidate;
    }
  }
  return null;
}

// ---------- /attach (tmux, kept for backward compatibility) ----------

function resolveTmuxBin() {
  const onPath = findOnPath('tmux');
  if (onPath) return onPath;
  for (const c of ['/usr/bin/tmux', '/usr/local/bin/tmux', '/opt/homebrew/bin/tmux']) {
    if (isExecutableFile(c)) return c;
  }
  return 'tmux';
}

function openSession(session, cwd, title) {
  title = title || 'omp: ' + session;
  const existing = vscode.window.terminals.find((t) => t.name === title);
  if (existing) {
    existing.show(false);
    return existing;
  }
  const terminal = vscode.window.createTerminal({
    name: title,
    cwd: cwd || defaultCwd(),
    shellPath: resolveTmuxBin(),
    shellArgs: ['attach-session', '-t', session],
  });
  terminal.show(false);
  return terminal;
}

function listSessions() {
  return new Promise((resolve) => {
    execFile(resolveTmuxBin(), ['list-sessions', '-F', '#{session_name}'], (err, stdout) => {
      if (err) return resolve([]);
      resolve(String(stdout).split('\n').map((s) => s.trim()).filter(Boolean));
    });
  });
}

async function attachCommand() {
  const all = await listSessions();
  const omp = all.filter((s) => s.startsWith('omp-'));
  const sessions = omp.length ? omp : all;
  if (!sessions.length) {
    vscode.window.showInformationMessage('OMP: no active tmux sessions.');
    return;
  }
  let picked = sessions[0];
  if (sessions.length > 1) {
    picked = await vscode.window.showQuickPick(sessions, { placeHolder: 'Select an omp tmux session' });
    if (!picked) return;
  }
  openSession(picked, undefined, undefined);
}

// ---------- /run (omp directly in the VS Code terminal, no tmux) ----------

function realOrResolved(p) {
  try {
    return fs.realpathSync(p);
  } catch (e) {
    return path.resolve(p);
  }
}

function isInside(child, parent) {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel));
}

// Allowed roots: the user's home directory and every open workspace folder (real paths).
function allowedRoots() {
  const roots = [realOrResolved(os.homedir())];
  for (const f of vscode.workspace.workspaceFolders || []) {
    if (f.uri.scheme === 'file') roots.push(realOrResolved(f.uri.fsPath));
  }
  return roots;
}

function validatePromptFile(p) {
  if (typeof p !== 'string' || !p || !path.isAbsolute(p)) {
    return { error: 'promptFile must be an absolute path inside your home directory or an open workspace (got: "' + p + '")' };
  }
  const resolved = path.resolve(p);
  let st;
  try {
    st = fs.statSync(resolved);
  } catch (e) {
    return { error: 'prompt file not found: ' + resolved };
  }
  if (!st.isFile()) return { error: 'promptFile is not a regular file: ' + resolved };
  let real;
  try {
    real = fs.realpathSync(resolved);
  } catch (e) {
    return { error: 'cannot read ' + resolved };
  }
  if (!allowedRoots().some((root) => isInside(real, root))) {
    return { error: 'promptFile resolves outside your home directory and open workspaces: ' + real };
  }
  return { path: real };
}

// Splits a leading "/ponytail ..." first line from the rest of the prompt.
function splitPrompt(text) {
  text = text.replace(/^\uFEFF/, '');
  const nl = text.indexOf('\n');
  const first = (nl === -1 ? text : text.slice(0, nl)).replace(/\r$/, '').trim();
  if (!first.startsWith('/ponytail ')) return { ponytailCmd: null, body: text.trim() };
  const rest = nl === -1 ? '' : text.slice(nl + 1);
  return { ponytailCmd: first, body: rest.replace(/^(?:[ \t]*\r?\n)+/, '').replace(/\s+$/, '') };
}

function resolveOmpBin() {
  const configured = String(vscode.workspace.getConfiguration('ompTerminalLauncher').get('binaryPath', '') || '').trim();
  if (configured) return expandHome(configured);
  const onPath = findOnPath('omp');
  if (onPath) return onPath;
  const home = os.homedir();
  const candidates = [
    path.join(home, '.local', 'bin', 'omp'),
    path.join(home, '.bun', 'bin', 'omp'),
    '/usr/local/bin/omp',
  ];
  if (process.platform === 'win32') {
    candidates.push(path.join(home, '.local', 'bin', 'omp.exe'), path.join(home, '.bun', 'bin', 'omp.exe'));
  }
  for (const c of candidates) {
    if (isExecutableFile(c)) return c;
  }
  return 'omp';
}

function runDirect(q) {
  const v = validatePromptFile(q.get('promptFile') || '');
  if (v.error) {
    vscode.window.showErrorMessage('OMP: ' + v.error);
    return;
  }
  let text;
  try {
    text = fs.readFileSync(v.path, 'utf8');
  } catch (e) {
    vscode.window.showErrorMessage('OMP: cannot read ' + v.path + ': ' + e.message);
    return;
  }
  const { ponytailCmd, body } = splitPrompt(text);
  if (!ponytailCmd && !body) {
    vscode.window.showErrorMessage('OMP: prompt file is empty: ' + v.path);
    return;
  }

  let cwd = q.get('cwd') || defaultCwd();
  if (cwd) {
    cwd = expandHome(cwd);
    let ok = false;
    try {
      ok = path.isAbsolute(cwd) && fs.statSync(cwd).isDirectory();
    } catch (e) {
      ok = false;
    }
    if (!ok) {
      vscode.window.showErrorMessage('OMP: cwd is not an existing directory: ' + cwd);
      return;
    }
  }

  const title = q.get('title') || 'omp: ' + path.basename(path.dirname(v.path));

  // omp takes several positional MESSAGES: the first becomes the initial message, the rest are
  // submitted one by one after it (awaited in order), and session.prompt runs "/" commands.
  // So "/ponytail lite" is executed first, then the body is sent as the next message.
  const messages = [];
  if (ponytailCmd) messages.push(ponytailCmd);
  if (body) messages.push(body);

  // Every /run opens a new tab, even if a tab with the same title already exists.
  const terminal = vscode.window.createTerminal({
    name: title,
    cwd: cwd || undefined,
    shellPath: resolveOmpBin(),
    shellArgs: ['--', ...messages],
  });
  terminal.show(false);
  return terminal;
}

function activate(context) {
  context.subscriptions.push(
    vscode.window.registerUriHandler({
      handleUri(uri) {
        const q = new URLSearchParams(uri.query);
        if (uri.path === '/run') {
          runDirect(q);
          return;
        }
        if (uri.path !== '/attach') {
          vscode.window.showErrorMessage('OMP: unknown path ' + uri.path);
          return;
        }
        const session = q.get('session') || '';
        if (!SESSION_RE.test(session)) {
          vscode.window.showErrorMessage('OMP: invalid tmux session name "' + session + '"');
          return;
        }
        openSession(session, q.get('cwd') || undefined, q.get('title') || undefined);
      },
    }),
    vscode.commands.registerCommand('ompLauncher.attach', attachCommand),
  );
}

function deactivate() {}

module.exports = { activate, deactivate, splitPrompt, validatePromptFile, resolveOmpBin };
