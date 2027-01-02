#!/usr/bin/env node
'use strict';

// This file deliberately has no dependencies and uses syntax Node 16 accepts.
// It must choose a runtime before FrontierMCP itself is installed or imported.
// FrontierMCP setup bootstrap revision 3.

const { spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const {
  access,
  chmod,
  copyFile,
  lstat,
  readlink,
  mkdtemp,
  mkdir,
  open,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} = require('node:fs/promises');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');

const PACKAGE = 'frontier-mcp';
const SERVER = 'frontier';
const REGISTRY = 'https://registry.npmjs.org';
const COMMON_TOOLS = [
  'create_tickets',
  'edit_map',
  'get_board',
  'get_tickets',
  'list_efforts',
  'update_ticket',
];
// --version names any release, so every list a release has had is right, and so
// is the one planned for the next major: a published script cannot learn it later.
const TOOL_LISTS = [
  [...COMMON_TOOLS, 'spec', 'migrate_effort'], // before 3.0
  [...COMMON_TOOLS, 'spec', 'check_tracker'], // 3.0 to 4.5
  [...COMMON_TOOLS, 'spec', 'check_tracker', 'edit_spec'],
  [...COMMON_TOOLS, 'check_tracker', 'edit_spec'], // the next major, without spec
];
const REQUEST_TIMEOUT_MS = 15_000;
const CLIENTS = ['cursor', 'claude-code', 'manual'];

if (require.main === module) {
  main(process.argv.slice(2)).catch(error => {
    process.stderr.write(`frontier setup failed: ${error.message}\n`);
    process.exitCode = 1;
  });
}

async function main(args) {
  const options = parseArguments(args);
  if (options.help) {
    printUsage();
    return;
  }
  if (options.doctor) {
    const report = await doctor(options.project ?? process.cwd());
    process.stdout.write(report.text);
    if (report.failed) process.exitCode = 1;
    return;
  }

  const release = await readRelease(options.version);
  const runtime = await selectRuntime(options.node, release.engines.node);
  const installation = await findOrInstall(runtime, options.version);
  const alternatives = await resolveAlternativeRuntimes(options);
  const launch = await durableLaunch(runtime, installation, {
    alternatives,
    version: options.version,
  });

  // The preflight starts in a disposable empty directory. It proves the exact
  // saved executable and entry work without creating or changing a tracker in
  // the repository where setup was invoked.
  await verifyLaunch(launch);

  const target =
    options.client === 'cursor'
      ? cursorConfigPath()
      : options.client === 'claude-code'
        ? claudeConfigPath()
        : 'your MCP client user configuration';
  const preview =
    options.client === 'cursor'
      ? await prepareConfig(target, launch)
      : options.client === 'claude-code'
        ? await prepareClaudeCode(target, launch)
        : { desired: { command: launch.command, args: launch.args } };
  printPreview({
    runtime,
    release,
    installation,
    target,
    preview,
    client: options.client,
    apply: options.apply,
  });

  if (!options.apply || options.client === 'manual') return;
  if (options.client === 'claude-code') {
    const claude =
      options.claude ??
      (await firstAccessible(commandCandidatesOnPath('claude', process.env, process.platform)));
    if (claude === undefined)
      throw new Error('Claude Code CLI `claude` was not found on PATH. Pass --claude PATH.');
    await applyClaudeCode(claude, target, preview, options.replace);
    process.stdout.write(
      'Applied Claude Code user scope with `claude mcp add-json --scope user`. Restart Claude Code sessions to use it.\n',
    );
    process.stdout.write(claudeShadowNotice(preview));
    return;
  }
  await applyConfig(target, preview, options.replace);
  process.stdout.write(
    `Applied Cursor user configuration at ${target}. Restart Cursor to use it.\n`,
  );
}

function parseArguments(args) {
  const options = {
    apply: false,
    bun: undefined,
    claude: undefined,
    client: 'cursor',
    deno: undefined,
    doctor: false,
    help: false,
    project: undefined,
    node: undefined,
    replace: false,
  };
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    const value = args[index + 1];
    if (argument === '--apply') {
      options.apply = true;
    } else if (argument === '--replace') {
      options.replace = true;
    } else if (argument === '--help' || argument === '-h') {
      options.help = true;
    } else if (argument === '--version' && value !== undefined) {
      options.version = value;
      index += 1;
    } else if (argument === '--node' && value !== undefined) {
      options.node = value;
      index += 1;
    } else if (argument === '--bun' && value !== undefined) {
      options.bun = value;
      index += 1;
    } else if (argument === '--deno' && value !== undefined) {
      options.deno = value;
      index += 1;
    } else if (argument === '--doctor') {
      options.doctor = true;
    } else if (argument === '--project' && value !== undefined) {
      options.project = value;
      index += 1;
    } else if (argument === '--claude' && value !== undefined) {
      options.claude = value;
      index += 1;
    } else if (argument === '--client' && value !== undefined) {
      options.client = value;
      index += 1;
    } else {
      throw new Error(`Unknown or incomplete argument: ${argument}`);
    }
  }
  if (
    !options.help &&
    !options.doctor &&
    (options.version === undefined || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(options.version))
  ) {
    throw new Error('Pass an exact released version, for example --version 0.4.0.');
  }
  if (!CLIENTS.includes(options.client)) {
    throw new Error(`--client must be ${CLIENTS.join(', ')}.`);
  }
  if (options.client === 'manual' && options.apply) {
    throw new Error('--apply is available only for Cursor or Claude Code user configuration.');
  }
  return options;
}

function printUsage() {
  process.stdout.write(`FrontierMCP setup bootstrap revision 3

Usage: node scripts/frontier-setup.cjs --version X.Y.Z [options]
       node scripts/frontier-setup.cjs --doctor [--project DIR]

Options:
  --node PATH       Use this Node executable instead of the current one.
  --bun PATH        Save this Bun candidate for verified project launches.
  --deno PATH       Save this Deno candidate for verified project launches.
  --client NAME     cursor (default) writes Cursor user scope; claude-code registers
                    Claude Code user scope through its CLI; manual prints an entry.
  --claude PATH     Claude Code CLI used by --client claude-code --apply.
  --apply           Write the previewed Cursor or Claude Code entry.
  --doctor          Report which client configs declare frontier and which are read.
  --project DIR     Repository the doctor inspects (default: current directory).
  --replace         Replace an existing different frontier entry, with a backup.
`);
}

function readRelease(version) {
  const url = `${REGISTRY}/${PACKAGE}/${encodeURIComponent(version)}`;
  return readJson(url).then(release => {
    if (release.name !== PACKAGE || release.version !== version || !release.engines?.node) {
      throw new Error(`Registry metadata for ${PACKAGE}@${version} has no usable Node engine.`);
    }
    return release;
  });
}

function readJson(url) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, { timeout: REQUEST_TIMEOUT_MS }, response => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', chunk => {
        body += chunk;
      });
      response.on('end', () => {
        if (response.statusCode !== 200) {
          reject(new Error(`Could not read ${url}: HTTP ${response.statusCode}.`));
          return;
        }
        try {
          resolve(JSON.parse(body));
        } catch (error) {
          reject(new Error(`Could not parse registry metadata from ${url}: ${error.message}`));
        }
      });
    });
    request.on('timeout', () => request.destroy(new Error(`Timed out reading ${url}.`)));
    request.on('error', error => reject(new Error(`Could not read ${url}: ${error.message}`)));
  });
}

async function selectRuntime(override, range, options = {}) {
  const environment = options.environment ?? process.env;
  const currentExecutable = options.currentExecutable ?? process.execPath;
  if (!isKnownEngineRange(range)) {
    throw new Error(
      `${PACKAGE} declares ${range}. This bootstrap understands only >=N and ^N.N.N clauses joined with ||; use a bootstrap released for that package version.`,
    );
  }
  if (override !== undefined) {
    const runtime = await resolvedRuntime(path.resolve(override), environment, 'override');
    if (supportsRange(runtime.version, range)) return runtime;
    throw new Error(
      `${runtime.executable} is Node ${formatVersion(runtime.version)}, but ${PACKAGE} requires ${range}.`,
    );
  }

  const current = await resolvedRuntime(path.resolve(currentExecutable), environment, 'current');
  if (supportsRange(current.version, range)) return current;

  const discovery = await discoverManagedRuntimes(
    environment,
    options.platform ?? process.platform,
  );
  const selected = selectManagedRuntime(discovery.runtimes, range);
  if (selected !== undefined) return selected;

  throw new Error(
    `${current.executable} is Node ${formatVersion(current.version)}, but ${PACKAGE} requires ${range}. ` +
      missingRuntimeGuidance(discovery.managers),
  );
}

async function resolvedRuntime(requested, environment, source, manager, repairCommand) {
  const executable = await stableRuntimePath(requested, environment);
  const version = await nodeVersion(executable, environment);
  return { executable, version, source, manager, repairCommand };
}

async function stableRuntimePath(requested, environment) {
  try {
    const { stdout } = await run(requested, ['-p', 'process.execPath'], {
      capture: true,
      env: environment,
    });
    const selected = stdout.trim();
    if (!path.isAbsolute(selected))
      throw new Error('The selected Node did not report an absolute path.');
    const resolved = await realpath(selected);
    // A manager shim can choose an executable from the setup project's pin.
    // Save the process it actually selected, never the shim itself.
    await nodeVersion(resolved, environment);
    return resolved;
  } catch (error) {
    throw new Error(
      `Could not resolve a stable Node executable from ${requested}: ${error.message}`,
      {
        cause: error,
      },
    );
  }
}

async function nodeVersion(executable, environment) {
  const { stdout } = await run(executable, ['--version'], { capture: true, env: environment });
  const match = /^v(\d+)\.(\d+)\.(\d+)\s*$/.exec(stdout);
  if (match === null) throw new Error(`${executable} did not report a Node version.`);
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
}

// This bootstrap intentionally recognizes the engine forms FrontierMCP has
// released. A new range needs a new bootstrap; refusing is safer than silently
// accepting a runtime with an incomplete semver implementation.
function supportsRange(version, range) {
  return range.split('||').some(part => supportsComparator(version, part.trim()));
}

function isKnownEngineRange(range) {
  return range.split('||').every(part => isKnownRange(part.trim()));
}

function isKnownRange(range) {
  return /^(?:>=|\^)(?:0|[1-9]\d*)\.\d+\.\d+$/.test(range) || /^(?:>=)(?:0|[1-9]\d*)$/.test(range);
}

function supportsComparator(version, comparator) {
  const match = /^(>=|\^)(\d+)(?:\.(\d+)\.(\d+))?$/.exec(comparator);
  if (match === null) return false;
  const floor = {
    major: Number(match[2]),
    minor: Number(match[3] ?? 0),
    patch: Number(match[4] ?? 0),
  };
  if (match[1] === '^' && version.major !== floor.major) return false;
  return compareVersions(version, floor) >= 0;
}

function compareVersions(left, right) {
  for (const part of ['major', 'minor', 'patch']) {
    if (left[part] !== right[part]) return left[part] - right[part];
  }
  return 0;
}

function formatVersion(version) {
  return `${version.major}.${version.minor}.${version.patch}`;
}

const MANAGER_ORDER = ['fnm', 'nvm', 'nvm-windows', 'volta', 'asdf', 'mise'];

async function discoverManagedRuntimes(environment, platform) {
  const discoveries = await Promise.all([
    discoverFnm(environment, platform),
    discoverNvm(environment, platform),
    discoverNvmWindows(environment, platform),
    discoverVolta(environment, platform),
    discoverAsdf(environment, platform),
    discoverMise(environment, platform),
  ]);
  const managers = discoveries.filter(discovery => discovery.found);
  const runtimes = deduplicateRuntimes(discoveries.flatMap(discovery => discovery.runtimes));
  return { managers, runtimes };
}

async function discoverFnm(environment, platform) {
  const repairCommand = 'fnm install 24';
  const roots = uniquePaths([
    environment.FNM_DIR,
    environment.XDG_DATA_HOME && path.join(environment.XDG_DATA_HOME, 'fnm'),
    platform === 'darwin' &&
      path.join(homeDirectory(environment), 'Library', 'Application Support', 'fnm'),
    platform === 'win32' && environment.APPDATA && path.join(environment.APPDATA, 'fnm'),
    path.join(homeDirectory(environment), '.local', 'share', 'fnm'),
    path.join(homeDirectory(environment), '.fnm'),
  ]);
  const command = await managerCommand('fnm', roots, environment, platform);
  const listed = await managerListedVersions(command, ['list'], environment);
  const runtimes = await runtimesFromLayouts(
    roots.map(root => ({
      root: path.join(root, 'node-versions'),
      suffix: ['installation', ...nodeLayout(platform)],
    })),
    'fnm',
    repairCommand,
    environment,
    listed,
  );
  return managerResult(
    'fnm',
    repairCommand,
    command !== undefined || runtimes.length > 0,
    runtimes,
  );
}

async function discoverNvm(environment, platform) {
  if (platform === 'win32') return emptyDiscovery('nvm', 'nvm install 24');
  const script = await nvmScript(environment);
  const repairCommand = 'nvm install 24';
  const roots = uniquePaths([
    environment.NVM_DIR,
    environment.XDG_CONFIG_HOME === undefined
      ? undefined
      : path.join(environment.XDG_CONFIG_HOME, 'nvm'),
    path.join(homeDirectory(environment), '.nvm'),
  ]);
  const listed =
    script === undefined
      ? undefined
      : await managerListedVersions(
          '/bin/bash',
          [
            '--noprofile',
            '--norc',
            '-c',
            '. "$1" --no-use; nvm ls --no-colors',
            'frontier-setup',
            script,
          ],
          {
            ...environment,
            NVM_DIR: path.dirname(script),
            PATH: `${environment.PATH ?? ''}:/usr/bin:/bin`,
          },
        );
  const runtimes = await runtimesFromLayouts(
    roots.map(root => ({ root: path.join(root, 'versions', 'node'), suffix: ['bin', 'node'] })),
    'nvm',
    repairCommand,
    environment,
    listed,
  );
  return managerResult('nvm', repairCommand, script !== undefined || runtimes.length > 0, runtimes);
}

async function nvmScript(environment) {
  const directories = [
    environment.NVM_DIR,
    environment.XDG_CONFIG_HOME === undefined
      ? undefined
      : path.join(environment.XDG_CONFIG_HOME, 'nvm'),
    path.join(homeDirectory(environment), '.nvm'),
  ].filter(Boolean);
  return firstAccessible(directories.map(directory => path.join(directory, 'nvm.sh')));
}

async function discoverNvmWindows(environment, platform) {
  const repairCommand = 'nvm install 24';
  if (platform !== 'win32') return emptyDiscovery('nvm-windows', repairCommand);
  const directRoots = uniquePaths([environment.NVM_HOME, nvmWindowsDefaultRoot(environment)]);
  const command = await managerCommand('nvm', directRoots, environment, platform);
  const root = await nvmWindowsRoot(command, environment);
  const roots = uniquePaths([root, ...directRoots]);
  const listed = await managerListedVersions(command, ['list'], environment);
  const runtimes = await runtimesFromLayouts(
    roots.map(candidate => ({ root: candidate, suffix: ['node.exe'] })),
    'nvm-windows',
    repairCommand,
    environment,
    listed,
  );
  const evidence = await Promise.all(roots.map(nvmWindowsRootEvidence));
  return managerResult(
    'nvm-windows',
    repairCommand,
    command !== undefined || evidence.some(Boolean) || runtimes.length > 0,
    runtimes,
  );
}

function nvmWindowsDefaultRoot(environment) {
  return environment.APPDATA === undefined ? undefined : path.join(environment.APPDATA, 'nvm');
}

async function nvmWindowsRootEvidence(root) {
  try {
    const entries = await readdir(root, { withFileTypes: true });
    return entries.some(
      entry =>
        entry.name === 'settings.txt' ||
        entry.name === 'nvm.exe' ||
        (entry.isDirectory() && /^v\d+\.\d+\.\d+$/.test(entry.name)),
    );
  } catch {
    return false;
  }
}

async function nvmWindowsRoot(command, environment) {
  if (environment.NVM_HOME !== undefined) return environment.NVM_HOME;
  if (command === undefined) return undefined;
  try {
    const { stdout } = await run(command, ['root'], {
      env: managerQueryEnvironment(environment),
      label: 'nvm root',
      cwd: os.tmpdir(),
      timeout: 5000,
    });
    return stdout.trim().replace(/^Current Root:\s*/i, '');
  } catch {
    return undefined;
  }
}

async function discoverVolta(environment, platform) {
  const repairCommand = 'volta fetch node@24';
  const roots = uniquePaths([
    environment.VOLTA_HOME,
    platform === 'win32' &&
      environment.LOCALAPPDATA &&
      path.join(environment.LOCALAPPDATA, 'Volta'),
    path.join(homeDirectory(environment), '.volta'),
  ]);
  const command = await managerCommand('volta', roots, environment, platform);
  const listed = command === undefined ? [] : await voltaListedVersions(command, environment);
  const runtimes = await runtimesFromLayouts(
    roots.map(root => ({
      root: path.join(root, 'tools', 'image', 'node'),
      suffix: nodeLayout(platform),
    })),
    'volta',
    repairCommand,
    environment,
    listed,
  );
  return managerResult(
    'volta',
    repairCommand,
    command !== undefined || runtimes.length > 0,
    runtimes,
  );
}

async function discoverAsdf(environment, platform) {
  const repairCommand = 'asdf install nodejs latest:24';
  if (platform === 'win32') return emptyDiscovery('asdf', repairCommand);
  const roots = uniquePaths([
    environment.ASDF_DATA_DIR,
    environment.ASDF_DIR,
    path.join(homeDirectory(environment), '.asdf'),
  ]);
  const command = await managerCommand('asdf', roots, environment, platform);
  const listed = await managerListedVersions(command, ['list', 'nodejs'], environment);
  const runtimes = await runtimesFromLayouts(
    roots.map(root => ({ root: path.join(root, 'installs', 'nodejs'), suffix: ['bin', 'node'] })),
    'asdf',
    repairCommand,
    environment,
    listed,
  );
  return managerResult(
    'asdf',
    repairCommand,
    command !== undefined || runtimes.length > 0,
    runtimes,
  );
}

async function discoverMise(environment, platform) {
  const repairCommand = 'mise install node@24';
  const roots = uniquePaths([
    environment.MISE_DATA_DIR,
    environment.XDG_DATA_HOME && path.join(environment.XDG_DATA_HOME, 'mise'),
    platform === 'win32' && environment.LOCALAPPDATA && path.join(environment.LOCALAPPDATA, 'mise'),
    path.join(homeDirectory(environment), '.local', 'share', 'mise'),
  ]);
  const command = await managerCommand('mise', roots, environment, platform);
  const listed = await managerListedVersions(
    command,
    ['ls', '--installed', '--no-header', 'node'],
    environment,
  );
  const runtimes = await runtimesFromLayouts(
    roots.map(root => ({
      root: path.join(root, 'installs', 'node'),
      suffix: nodeLayout(platform),
    })),
    'mise',
    repairCommand,
    environment,
    listed,
  );
  return managerResult(
    'mise',
    repairCommand,
    command !== undefined || runtimes.length > 0,
    runtimes,
  );
}

function emptyDiscovery(manager, repairCommand) {
  return { found: false, manager, repairCommand, runtimes: [] };
}

function nodeLayout(platform) {
  return platform === 'win32' ? ['node.exe'] : ['bin', 'node'];
}

function managerResult(manager, repairCommand, found, runtimes) {
  return { found, manager, repairCommand, runtimes };
}

async function runtimesFromLayouts(layouts, manager, repairCommand, environment, listed) {
  const candidates = (await Promise.all(layouts.map(runtimeCandidatesFromLayout))).flat();
  const allowed =
    listed === undefined || listed.length === 0
      ? candidates
      : candidates.filter(candidate =>
          listed.some(version => compareVersions(version, candidate.version) === 0),
        );
  const outcomes = await Promise.allSettled(
    allowed.map(async candidate => {
      const runtime = await resolvedRuntime(
        candidate.executable,
        environment,
        'manager',
        manager,
        repairCommand,
      );
      if (compareVersions(runtime.version, candidate.version) !== 0)
        throw new Error('Runtime version does not match its manager directory.');
      return runtime;
    }),
  );
  return outcomes.filter(outcome => outcome.status === 'fulfilled').map(outcome => outcome.value);
}

async function runtimeCandidatesFromLayout(layout) {
  try {
    return (await readdir(layout.root, { withFileTypes: true }))
      .filter(entry => entry.isDirectory())
      .flatMap(entry => {
        const version = /^v?\d+\.\d+\.\d+$/.test(entry.name)
          ? listedVersions(entry.name)[0]
          : undefined;
        return version === undefined
          ? []
          : [{ executable: path.join(layout.root, entry.name, ...layout.suffix), version }];
      });
  } catch {
    return [];
  }
}

function listedVersions(output) {
  const versions = [];
  const expression = /(?:v|node@)?(\d+)\.(\d+)\.(\d+)/g;
  let match;
  while ((match = expression.exec(output)) !== null) {
    const version = { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
    if (!versions.some(candidate => compareVersions(candidate, version) === 0))
      versions.push(version);
  }
  return versions;
}

function deduplicateVersions(versions) {
  return versions.filter(
    (version, index) =>
      versions.findIndex(candidate => compareVersions(candidate, version) === 0) === index,
  );
}

function voltaInstalledNodeVersions(output) {
  let inNodeRuntimes = false;
  const versions = [];
  for (const line of output.split(/\r?\n/)) {
    if (/^\s*Node runtimes:\s*$/i.test(line)) {
      inNodeRuntimes = true;
    } else if (/^\S.*:\s*$/.test(line)) {
      inNodeRuntimes = false;
    } else if (inNodeRuntimes) {
      versions.push(...listedVersions(line));
    }
  }
  return deduplicateVersions(versions);
}

async function voltaListedVersions(command, environment) {
  try {
    const { stdout } = await run(command, ['list', 'all', '--format', 'plain'], {
      env: managerQueryEnvironment(environment),
      label: 'volta list',
      cwd: os.tmpdir(),
      timeout: 5000,
    });
    return voltaInstalledNodeVersions(stdout);
  } catch {
    return [];
  }
}

// Commands are read-only installed-version queries. Missing commands, older CLI
// syntax, and unrecognized output fall back to probing the known local layouts.
async function managerListedVersions(command, args, environment) {
  if (command === undefined) return undefined;
  try {
    const { stdout } = await run(command, args, {
      cwd: os.tmpdir(),
      env: managerQueryEnvironment(environment),
      timeout: 5000,
    });
    return listedVersions(stdout);
  } catch {
    return undefined;
  }
}

function managerQueryEnvironment(environment) {
  // A manager executable may itself be a Bash script. Noninteractive Bash
  // sources BASH_ENV even when no shell profile was requested.
  return { ...environment, BASH_ENV: '', NO_COLOR: '1' };
}

function deduplicateRuntimes(runtimes) {
  const byPath = new Map();
  for (const runtime of runtimes) {
    if (!byPath.has(runtime.executable)) byPath.set(runtime.executable, runtime);
  }
  return [...byPath.values()];
}

function selectManagedRuntime(runtimes, range) {
  return runtimes
    .filter(runtime => supportsRange(runtime.version, range))
    .reduce(
      (selected, candidate) =>
        selected === undefined || compareManagedRuntimes(candidate, selected) < 0
          ? candidate
          : selected,
      undefined,
    );
}

function compareManagedRuntimes(left, right) {
  const lts = Number(right.version.major === 24) - Number(left.version.major === 24);
  if (lts !== 0) return lts;
  const version = compareVersions(right.version, left.version);
  if (version !== 0) return version;
  const manager = MANAGER_ORDER.indexOf(left.manager) - MANAGER_ORDER.indexOf(right.manager);
  if (manager !== 0) return manager;
  return left.executable.localeCompare(right.executable);
}

function missingRuntimeGuidance(managers) {
  if (managers.length === 0)
    return 'No supported Node version manager was found. Install fnm, then run `fnm install 24` and rerun setup. Setup will not alter project pins or shell profiles.';
  const commands = managers
    .map(manager => `${manager.manager}: ${manager.repairCommand}`)
    .join('; ');
  return `No compatible installed Node was found. Install Node 24 LTS with one detected manager (${commands}), then rerun setup. Setup will not alter project pins or shell profiles.`;
}

async function managerCommand(name, roots, environment, platform) {
  const extensions = platform === 'win32' ? ['.exe', '.cmd', '.bat', ''] : [''];
  const rooted = roots.flatMap(root => [
    ...extensions.map(extension => path.join(root, 'bin', `${name}${extension}`)),
    ...extensions.map(extension => path.join(root, `${name}${extension}`)),
  ]);
  return firstAccessible([...rooted, ...commandCandidatesOnPath(name, environment, platform)]);
}

function commandCandidatesOnPath(name, environment, platform) {
  const directories = (environment.PATH ?? '').split(path.delimiter).filter(Boolean);
  const extensions = platform === 'win32' ? ['.exe', '.cmd', '.bat', ''] : [''];
  return directories.flatMap(directory =>
    extensions.map(extension => path.join(directory, `${name}${extension}`)),
  );
}

function uniquePaths(paths) {
  return [...new Set(paths.filter(Boolean))];
}

async function firstAccessible(candidates) {
  const checks = await Promise.all(
    candidates.map(async candidate => {
      try {
        await access(candidate);
        return candidate;
      } catch {
        return undefined;
      }
    }),
  );
  return checks.find(Boolean);
}

async function resolveAlternativeRuntimes(options, environment = process.env) {
  return {
    bun: await resolveAlternativeRuntime('bun', options.bun, environment),
    deno: await resolveAlternativeRuntime('deno', options.deno, environment),
  };
}

async function resolveAlternativeRuntime(name, override, environment) {
  const requested =
    override === undefined
      ? await firstAccessible(commandCandidatesOnPath(name, environment, process.platform))
      : path.resolve(override);
  if (requested === undefined) return undefined;
  try {
    return await realpath(requested);
  } catch (error) {
    if (override === undefined) return undefined;
    throw new Error(`Could not resolve the requested ${name} executable ${requested}.`, {
      cause: error,
    });
  }
}

async function durableLaunch(runtime, installation, options = {}) {
  const selector = launcherSelectorSource({
    alternatives: options.alternatives ?? {},
    entry: installation.entry,
    node: runtime.executable,
    packageVersion: options.version,
    repairCommand: runtime.repairCommand ?? 'fnm install 24',
  });
  const selectorDigest = createHash('sha256').update(selector).digest('hex').slice(0, 24);
  const selectorPath = path.join(installation.directory, `frontier-select-${selectorDigest}.cjs`);
  await writeImmutable(selectorPath, selector);
  const contents =
    process.platform === 'win32'
      ? windowsLaunchWrapper(runtime, selectorPath)
      : posixLaunchWrapper(runtime, selectorPath);
  const digest = createHash('sha256').update(contents).digest('hex').slice(0, 24);
  const wrapper = path.join(
    installation.directory,
    `frontier-launch-${digest}${process.platform === 'win32' ? '.cmd' : ''}`,
  );
  // A preview must never redirect a launcher already named by saved configuration.
  await writeImmutable(wrapper, contents);
  if (process.platform !== 'win32') await chmod(wrapper, 0o755);
  return { command: wrapper, args: [] };
}

async function writeImmutable(target, contents) {
  try {
    await writeFile(target, contents, { encoding: 'utf8', flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST' || (await readFile(target, 'utf8')) !== contents) throw error;
  }
}

function posixLaunchWrapper(runtime, selector) {
  const repair = runtime.repairCommand ?? 'fnm install 24';
  return `#!/bin/sh
if [ ! -x ${shellQuote(runtime.executable)} ]; then
  printf '%s\\n' ${shellQuote(`FrontierMCP cannot find its configured Node runtime: ${runtime.executable}`)} >&2
  printf '%s\\n' ${shellQuote(`Repair it with ${repair}, then rerun FrontierMCP setup.`)} >&2
  exit 127
fi
exec ${shellQuote(runtime.executable)} ${shellQuote(selector)} "$@"
`;
}

function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'"'"'`)}'`;
}

function windowsLaunchWrapper(runtime, selector) {
  const node = windowsBatchQuote(runtime.executable);
  const quotedSelector = windowsBatchQuote(selector);
  const repair = runtime.repairCommand ?? 'fnm install 24';
  return `@echo off
setlocal DisableDelayedExpansion
if not exist ${node} (
  >&2 echo FrontierMCP cannot find its configured Node runtime: ${windowsBatchText(runtime.executable)}
  >&2 echo Repair it with ${windowsBatchText(repair)}, then rerun FrontierMCP setup.
  exit /b 127
)
${node} ${quotedSelector} %*
exit /b %ERRORLEVEL%
`;
}

function launcherSelectorSource(configuration) {
  return `'use strict';
const { spawn, spawnSync } = require('node:child_process');
const { existsSync, readFileSync, realpathSync, statSync } = require('node:fs');
const path = require('node:path');
const configuration = ${JSON.stringify(configuration)};

const choice = chooseRuntime();
if (choice.message) process.stderr.write(\`FrontierMCP: \${choice.message}\\n\`);
const child = spawn(choice.command, choice.args.concat(process.argv.slice(2)), {
  cwd: process.cwd(),
  env: process.env,
  stdio: 'inherit',
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal));
}
child.on('error', error => {
  process.stderr.write(\`FrontierMCP could not start \${choice.runtime}: \${error.message}\\n\`);
  process.exitCode = 127;
});
child.on('exit', (code, signal) => {
  if (code !== null && code !== 0 && choice.runtime !== 'configured Node') {
    process.stderr.write(\`FrontierMCP: the \${choice.runtime} npm launcher exited \${code}; check that the pinned package is cached or the registry is reachable\\n\`);
  }
  process.exitCode = code ?? (signal ? 1 : 0);
});

function chooseRuntime() {
  const node = {
    runtime: 'configured Node',
    command: configuration.node,
    args: [configuration.entry],
  };
  const requested = process.env.FRONTIER_RUNTIME?.toLowerCase();
  if (requested !== undefined && !['node', 'bun', 'deno'].includes(requested)) {
    return fallback(node, \`FRONTIER_RUNTIME=\${requested} is invalid; expected node, bun, or deno; using configured Node\`);
  }
  if (requested === 'node') return node;

  const workspace = resolveLaunchWorkspace(process.cwd());
  if (workspace === undefined && requested === undefined) {
    return fallback(node, 'no launch workspace marker was found; using configured Node');
  }
  const markers = workspace === undefined ? { bun: false, deno: false } : findMarkers(process.cwd(), workspace);
  let selected = requested;
  if (selected === undefined) {
    if (markers.bun && markers.deno) {
      return fallback(node, 'both Bun and Deno markers were found; using configured Node unless FRONTIER_RUNTIME chooses one');
    }
    if (markers.bun) selected = 'bun';
    else if (markers.deno) selected = 'deno';
    else return node;
  }
  return alternative(selected, node);
}

function alternative(runtime, node) {
  const packageVerified =
    runtime === 'bun'
      ? ['0.3.1', '0.4.0'].includes(configuration.packageVersion)
      : configuration.packageVersion === '0.3.1';
  if (!packageVerified || process.platform !== 'darwin' || process.arch !== 'arm64') {
    return fallback(node, \`\${runtimeName(runtime)} is not verified for frontier-mcp@\${configuration.packageVersion} on \${process.platform}/\${process.arch}; using configured Node\`);
  }
  const executable = configuration.alternatives[runtime];
  if (!executable || !existsSync(executable)) {
    return fallback(node, \`\${runtimeName(runtime)} was selected but no saved executable is available; using configured Node\`);
  }
  const probe = spawnSync(executable, ['--version'], { encoding: 'utf8', timeout: 3000 });
  const output = \`\${probe.stdout ?? ''} \${probe.stderr ?? ''}\`;
  const version = runtime === 'bun'
    ? /(?:^|\\s)(\\d+\\.\\d+\\.\\d+)(?:\\s|$)/.exec(output)?.[1]
    : /(?:^|\\s)deno\\s+(\\d+\\.\\d+\\.\\d+)(?:\\s|$)/i.exec(output)?.[1];
  const expected = runtime === 'bun' ? '1.3.14' : '2.9.6';
  if (probe.status !== 0 || version !== expected) {
    return fallback(node, \`\${runtimeName(runtime)} \${version ?? 'with an unreadable version'} is not verified (expected \${expected}); using configured Node\`);
  }
  if (runtime === 'bun') {
    return {
      runtime: 'Bun',
      command: executable,
      args: ['x', '--bun', \`frontier-mcp@\${configuration.packageVersion}\`],
    };
  }
  return {
    runtime: 'Deno',
    command: executable,
    args: [
      'run',
      '--no-config',
      '--no-lock',
      '--node-modules-dir=none',
      '--no-prompt',
      '--allow-read',
      '--allow-write',
      '--allow-env',
      \`npm:frontier-mcp@\${configuration.packageVersion}\`,
    ],
  };
}

function resolveLaunchWorkspace(start) {
  let current;
  try {
    current = realpathSync(start);
  } catch {
    return undefined;
  }
  while (true) {
    if (isDirectory(path.join(current, '.scratch')) || existsSync(path.join(current, '.git'))) return current;
    const parent = path.dirname(current);
    if (parent === current) return undefined;
    current = parent;
  }
}

function findMarkers(start, workspace) {
  let current = realpathSync(start);
  const found = { bun: false, deno: false };
  while (true) {
    found.bun ||= existsSync(path.join(current, 'bun.lock')) || existsSync(path.join(current, 'bun.lockb')) || hasBunPackageManager(current);
    found.deno ||= ['deno.json', 'deno.jsonc', 'deno.lock'].some(name => existsSync(path.join(current, name)));
    if (current === workspace) return found;
    const parent = path.dirname(current);
    if (parent === current || !isWithin(parent, workspace)) return found;
    current = parent;
  }
}

function hasBunPackageManager(directory) {
  try {
    const manifest = JSON.parse(readFileSync(path.join(directory, 'package.json'), 'utf8'));
    return typeof manifest.packageManager === 'string' && manifest.packageManager.startsWith('bun@');
  } catch {
    return false;
  }
}

function isWithin(candidate, workspace) {
  const relative = path.relative(workspace, candidate);
  return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative));
}

function isDirectory(target) {
  try {
    return statSync(target).isDirectory();
  } catch {
    return false;
  }
}

function runtimeName(runtime) {
  return runtime === 'bun' ? 'Bun' : 'Deno';
}

function fallback(node, message) {
  return { ...node, message };
}
`;
}

function windowsBatchQuote(value) {
  // Metacharacters are literal within quotes; carets here would change the path.
  // Percent expansion still occurs in batch files, even within quotes.
  if (/["\r\n]/.test(value)) throw new Error('Invalid Windows launcher path.');
  return `"${String(value).replace(/%/g, '%%')}"`;
}

function windowsBatchText(value) {
  return String(value)
    .replace(/\^/g, '^^')
    .replace(/%/g, '%%')
    .replace(/&/g, '^&')
    .replace(/\|/g, '^|')
    .replace(/</g, '^<')
    .replace(/>/g, '^>')
    .replace(/\(/g, '^(')
    .replace(/\)/g, '^)');
}

async function findOrInstall(runtime, version) {
  const root = path.join(dataRoot(), 'frontier-mcp', version);
  await mkdir(root, { recursive: true });
  const existing = await verifiedInstallation(root, runtime);
  if (existing !== undefined) return existing;

  // pnpm uses absolute directory junctions on Windows. Installing under one
  // parent and renaming that parent leaves those junctions aimed at the old
  // path, so create the unique immutable destination before pnpm runs.
  const destination = await mkdtemp(path.join(root, 'installed-'));
  try {
    await installPackage(destination, runtime, version);
    const entry = packageEntry(destination);
    await verifyLaunch({ command: runtime.executable, args: [entry] });
    return { directory: destination, entry, reused: false };
  } catch (error) {
    await rm(destination, { recursive: true, force: true });
    throw error;
  }
}

async function verifiedInstallation(root, runtime) {
  const entries = await readdir(root, { withFileTypes: true });
  const candidates = entries
    .filter(candidate => candidate.isDirectory() && candidate.name.startsWith('installed-'))
    .map(candidate => path.join(root, candidate.name));
  return findVerifiedInstallation(candidates, runtime);
}

async function findVerifiedInstallation(candidates, runtime, index = 0) {
  const directory = candidates[index];
  if (directory === undefined) return undefined;
  const entry = packageEntry(directory);
  try {
    const manifest = JSON.parse(
      await readFile(path.join(directory, 'node_modules', PACKAGE, 'package.json'), 'utf8'),
    );
    const expectedVersion = path.basename(path.dirname(directory));
    if (manifest.name !== PACKAGE || manifest.version !== expectedVersion) {
      throw new Error('The installed package does not match its pinned directory.');
    }
    await stat(entry);
    await verifyLaunch({ command: runtime.executable, args: [entry] });
    return { directory, entry, reused: true };
  } catch {
    // An interrupted or manually altered installation stays untouched. A new
    // immutable installation will be staged beside it instead.
    return findVerifiedInstallation(candidates, runtime, index + 1);
  }
}

function packageEntry(directory) {
  return path.join(directory, 'node_modules', PACKAGE, 'dist', 'bin.js');
}

async function installPackage(directory, runtime, version) {
  const pnpm = await selectedPnpm(runtime);
  await writeFile(path.join(directory, 'package.json'), '{"private":true}\n', 'utf8');
  await run(
    pnpm.command,
    [
      ...pnpm.args,
      '--dir',
      directory,
      'add',
      '--prod',
      '--ignore-scripts',
      '--save-exact',
      `${PACKAGE}@${version}`,
    ],
    { cwd: directory, env: selectedRuntimeEnvironment(runtime), label: 'pnpm install' },
  );
}

async function selectedPnpm(runtime) {
  const nodeDirectory = path.dirname(runtime.executable);
  const moduleDirectories = [
    path.resolve(nodeDirectory, '..', 'lib', 'node_modules'),
    path.join(nodeDirectory, 'node_modules'),
  ];
  const candidates = moduleDirectories.flatMap(moduleDirectory => [
    {
      args: [path.join(moduleDirectory, 'pnpm', 'bin', 'pnpm.cjs')],
      script: path.join(moduleDirectory, 'pnpm', 'bin', 'pnpm.cjs'),
    },
    {
      args: [path.join(moduleDirectory, 'corepack', 'dist', 'corepack.js'), 'pnpm@10'],
      script: path.join(moduleDirectory, 'corepack', 'dist', 'corepack.js'),
    },
  ]);
  return firstWorkingPnpm(candidates, runtime);
}

async function firstWorkingPnpm(candidates, runtime, index = 0) {
  const candidate = candidates[index];
  if (candidate === undefined) {
    throw new Error(
      `No usable pnpm or Corepack installation accompanies ${runtime.executable}. Install pnpm with that Node's Corepack, then rerun setup. See https://pnpm.io/installation.`,
    );
  }
  try {
    await access(candidate.script);
    await run(runtime.executable, [...candidate.args, '--version'], {
      cwd: os.tmpdir(),
      env: selectedRuntimeEnvironment(runtime),
      capture: true,
    });
    return { command: runtime.executable, args: candidate.args };
  } catch {
    return firstWorkingPnpm(candidates, runtime, index + 1);
  }
}

function selectedRuntimeEnvironment(runtime) {
  const nodeDirectory = path.dirname(runtime.executable);
  return {
    ...process.env,
    COREPACK_ENABLE_AUTO_PIN: '0',
    PATH: `${nodeDirectory}${path.delimiter}${process.env.PATH ?? ''}`,
  };
}

function dataRoot() {
  const home = homeDirectory();
  if (process.platform === 'win32')
    return process.env.LOCALAPPDATA ?? path.join(home, 'AppData', 'Local');
  if (process.platform === 'darwin') return path.join(home, 'Library', 'Application Support');
  return process.env.XDG_DATA_HOME ?? path.join(home, '.local', 'share');
}

function homeDirectory(environment = process.env) {
  return environment.HOME ?? environment.USERPROFILE ?? os.homedir();
}

async function verifyLaunch(launch, options = {}) {
  const fixture = await mkdtemp(path.join(os.tmpdir(), 'frontier-setup-check-'));
  let verificationError;
  try {
    await protocolCheck(launch, fixture, undefined, options);
  } catch (error) {
    verificationError = error;
  }
  try {
    // Windows may release the launcher's working-directory handle just after
    // the process closes. This directory is disposable, so let Node's recursive
    // remover retry only its documented transient filesystem errors.
    await rm(fixture, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  } catch (cleanupError) {
    if (verificationError === undefined) throw cleanupError;
    verificationError.message += `\nPreflight cleanup also failed: ${cleanupError.message}`;
  }
  if (verificationError !== undefined) throw verificationError;
}

function protocolCheck(
  launch,
  cwd,
  environment = minimalLaunchEnvironment(launch.command),
  options = {},
) {
  return new Promise((resolve, reject) => {
    const batch = process.platform === 'win32' && launch.command.endsWith('.cmd');
    if (batch && launch.args.length !== 0)
      throw new Error('Setup batch launch takes no arguments.');
    const command = batch
      ? path.join(environment.SystemRoot ?? environment.SYSTEMROOT, 'System32', 'cmd.exe')
      : launch.command;
    // Match the batch launch used by MCP clients with cross-spawn. The setup
    // wrapper takes no arguments, so only its literal filename needs escaping.
    const args = batch
      ? ['/d', '/s', '/c', `"${launch.command.replace(/([()\][%!^"`<>&|;, *?])/g, '^$1')}"`]
      : launch.args;
    const child = spawn(command, args, {
      cwd,
      env: environment,
      windowsVerbatimArguments: batch,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stderr = '';
    let stdout = '';
    let settled = false;
    let initialized = false;
    const timeout = setTimeout(
      () =>
        finish(new Error(`${options.label ?? 'MCP launch'} timed out waiting for the handshake.`)),
      options.timeout ?? REQUEST_TIMEOUT_MS,
    );

    child.stderr.setEncoding('utf8');
    child.stderr.on('data', chunk => {
      stderr += chunk;
    });
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      stdout += chunk;
      let newline;
      while ((newline = stdout.indexOf('\n')) !== -1) {
        const line = stdout.slice(0, newline).trim();
        stdout = stdout.slice(newline + 1);
        if (line.length === 0) continue;
        let message;
        try {
          message = JSON.parse(line);
        } catch {
          finish(new Error(`Server wrote non-protocol output to stdout: ${line.slice(0, 200)}`));
          return;
        }
        if (message.id === 1) {
          if (message.error !== undefined) {
            finish(new Error(`MCP initialization failed: ${JSON.stringify(message.error)}`));
            return;
          }
          initialized = true;
          send(child, { jsonrpc: '2.0', method: 'notifications/initialized' });
          send(child, { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
        } else if (message.id === 2) {
          const names = (message.result?.tools ?? []).map(tool => tool.name);
          const known = TOOL_LISTS.some(
            list => list.length === names.length && list.every(name => names.includes(name)),
          );
          if (!initialized || !known) {
            finish(
              new Error(
                'MCP tools/list did not return the tools of a FrontierMCP release. ' +
                  'For a release newer than this script, take the script from that release.',
              ),
            );
            return;
          }
          finish();
        }
      }
    });
    child.on('error', error =>
      finish(new Error(`Could not launch ${launch.command}: ${error.message}`, { cause: error })),
    );
    child.stdin.on('error', error => {
      if (!settled)
        finish(
          new Error(`Could not write to ${launch.command}: ${error.message}`, { cause: error }),
        );
    });
    child.on('exit', code => {
      if (!settled) finish(new Error(`Server exited before verification (code ${code}).`));
    });
    send(child, {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-11-25',
        capabilities: {},
        clientInfo: { name: 'frontier-setup', version: '1' },
      },
    });

    function finish(error) {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      let finishError = error;
      let completed = false;
      let forceClose;
      child.stdin.end();
      const shutdown = setTimeout(() => {
        void forceProcessTree(child, environment, options.forceTimeout ?? 2000).then(() => {
          if (completed) return;
          forceClose = setTimeout(
            () =>
              complete(
                finishError ??
                  new Error(
                    `${options.label ?? 'MCP launch'} did not exit after bounded termination.`,
                  ),
              ),
            250,
          );
        });
      }, options.shutdownTimeout ?? 2000);
      child.once('close', () => {
        complete(finishError);
      });

      function complete(resultError) {
        if (completed) return;
        completed = true;
        clearTimeout(shutdown);
        clearTimeout(forceClose);
        const detail = stderr.trim();
        if (resultError !== undefined) {
          reject(
            new Error(
              detail ? `${resultError.message}\nServer stderr: ${detail}` : resultError.message,
            ),
          );
        } else resolve({ stderr: detail });
      }
    }
  });
}

function forceProcessTree(child, environment, timeout) {
  if (process.platform !== 'win32') {
    return new Promise(resolve => {
      let done = false;
      let timer;
      child.once('close', complete);
      child.kill('SIGTERM');
      timer = setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
        complete();
      }, timeout);

      function complete() {
        if (done) return;
        done = true;
        clearTimeout(timer);
        child.off('close', complete);
        resolve();
      }
    });
  }
  if (child.pid === undefined) return Promise.resolve();

  return new Promise(resolve => {
    const systemRoot = environment.SystemRoot ?? environment.SYSTEMROOT ?? 'C:\\Windows';
    const killer = spawn(
      path.join(systemRoot, 'System32', 'taskkill.exe'),
      ['/pid', String(child.pid), '/t', '/f'],
      { stdio: 'ignore', windowsHide: true },
    );
    let done = false;
    const timer = setTimeout(() => {
      killer.kill();
      complete();
    }, timeout);
    killer.on('error', complete);
    killer.on('close', complete);

    function complete() {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve();
    }
  });
}

function minimalLaunchEnvironment(command) {
  const environment = { PATH: path.dirname(command) };
  for (const name of ['HOME', 'USERPROFILE', 'SystemRoot', 'SYSTEMROOT', 'TEMP', 'TMP']) {
    if (process.env[name] !== undefined) environment[name] = process.env[name];
  }
  return environment;
}

function send(child, message) {
  child.stdin.write(`${JSON.stringify(message)}\n`);
}

function cursorConfigPath() {
  return path.join(homeDirectory(), '.cursor', 'mcp.json');
}

async function prepareConfig(target, launch) {
  let source = '';
  let config = {};
  let hasExistingFile = false;
  try {
    source = await readFile(target, 'utf8');
    hasExistingFile = true;
    config = JSON.parse(source);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw new Error(`Refusing to replace invalid Cursor JSON at ${target}: ${error.message}`, {
        cause: error,
      });
    }
  }
  if (!isObject(config) || (config.mcpServers !== undefined && !isObject(config.mcpServers))) {
    throw new Error(`Refusing to replace invalid Cursor configuration at ${target}.`);
  }
  const servers = config.mcpServers ?? {};
  const existing = servers[SERVER];
  const desired = { command: launch.command, args: launch.args };
  const identical = JSON.stringify(existing) === JSON.stringify(desired);
  const next = { ...config, mcpServers: { ...servers, [SERVER]: desired } };
  return { existing, fingerprint: source, hasExistingFile, identical, next, desired };
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function printPreview({ runtime, release, installation, target, preview, client, apply }) {
  process.stdout.write(`Runtime: ${runtime.executable} (Node ${formatVersion(runtime.version)})\n`);
  process.stdout.write(
    `Package: ${PACKAGE}@${release.version} (requires ${release.engines.node})\n`,
  );
  process.stdout.write(
    `Installation: ${installation.directory}${installation.reused ? ' (reused after verification)' : ''}\n`,
  );
  process.stdout.write(`${CLIENT_LABELS[client]}: ${target}\n`);
  if (client === 'claude-code') {
    if (process.platform === 'win32') process.stdout.write('In PowerShell:\n');
    process.stdout.write(`${manualClaudeCommand(preview.desired, process.platform)}\n`);
    for (const shadow of preview.shadows)
      process.stdout.write(
        `Warning: ${shadow.file} has a ${shadow.scope}-scope frontier entry, which outranks user scope in ${preview.directory}${shadow.scope === 'project' ? ' once approved' : ''}; Claude Code started there uses it, not this one.\n`,
      );
  } else {
    process.stdout.write(
      `${JSON.stringify({ mcpServers: { [SERVER]: preview.desired } }, null, 2)}\n`,
    );
  }
  if (client !== 'manual' && !preview.identical && preview.existing !== undefined) {
    process.stdout.write('An existing frontier entry needs --replace before --apply.\n');
  }
  if (client !== 'manual' && !apply)
    process.stdout.write(
      `Preview only. Add --apply to write this ${client === 'cursor' ? 'Cursor' : 'Claude Code'} entry.\n`,
    );
}

async function applyConfig(target, preview, replace, afterPreparation) {
  const guard = `${target}.frontier-setup.lock`;
  await mkdir(path.dirname(target), { recursive: true });
  let handle;
  try {
    handle = await open(guard, 'wx');
  } catch (error) {
    if (error.code === 'EEXIST')
      throw new Error(
        `Another FrontierMCP setup is applying ${target}. Try again when it finishes.`,
        { cause: error },
      );
    throw error;
  }
  let temporary;
  try {
    if (preview.existing !== undefined && !preview.identical && !replace) {
      throw new Error(
        'Cursor already has a different frontier entry. Review the preview and rerun with --replace.',
      );
    }
    if (preview.identical) {
      await assertConfigUnchanged(target, preview.fingerprint);
      return;
    }
    if (preview.hasExistingFile) {
      const backup = `${target}.frontier-backup-${new Date().toISOString().replace(/[:.]/g, '-')}`;
      await copyFile(target, backup);
      process.stdout.write(`Backup: ${backup}\n`);
    }
    temporary = `${target}.frontier-setup-${process.pid}-${Date.now()}`;
    await writeFile(temporary, `${JSON.stringify(preview.next, null, 2)}\n`, 'utf8');
    if (afterPreparation !== undefined) await afterPreparation();
    await assertConfigUnchanged(target, preview.fingerprint);
    await rename(temporary, target);
  } finally {
    if (temporary !== undefined) await rm(temporary, { force: true });
    await handle.close();
    await rm(guard, { force: true });
  }
}

async function assertConfigUnchanged(target, fingerprint) {
  let current = '';
  try {
    current = await readFile(target, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (current !== fingerprint) {
    throw new Error(`Cursor configuration changed since preview; refusing to overwrite ${target}.`);
  }
}

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env,
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: options.timeout,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      stdout += chunk;
    });
    child.stderr.on('data', chunk => {
      stderr += chunk;
    });
    child.on('error', error => reject(error));
    child.on('close', code => {
      if (code === 0) resolve({ stdout, stderr });
      else
        reject(
          new Error(
            `${options.label ?? command} exited ${code}: ${stderr.trim() || stdout.trim()}`,
          ),
        );
    });
  });
}

const CLIENT_LABELS = {
  cursor: 'Cursor user config',
  'claude-code': 'Claude Code user config',
  manual: 'Manual client entry',
};

function claudeConfigPath() {
  return path.join(homeDirectory(), '.claude.json');
}

// Claude Code keeps user and local scope in ~/.claude.json and rewrites that
// file itself while running, so setup only reads it and leaves the write to
// the client's own CLI. The fingerprint covers the frontier entry alone.
async function prepareClaudeCode(
  target,
  launch,
  directory = process.cwd(),
  platform = process.platform,
) {
  const config = await readClaudeConfig(target);
  const existing = isObject(config.mcpServers) ? config.mcpServers[SERVER] : undefined;
  const desired = { type: 'stdio', command: launch.command, args: launch.args };
  const identical =
    existing !== undefined &&
    existing.command === desired.command &&
    JSON.stringify(existing.args ?? []) === JSON.stringify(desired.args) &&
    (existing.type === undefined || existing.type === 'stdio');
  const shadows = await higherClaudeScopes(target, config, directory, platform);
  return {
    desired,
    directory,
    existing,
    fingerprint: JSON.stringify(existing),
    identical,
    shadows,
  };
}

// Local scope, then an approved .mcp.json in the launch directory or any
// directory above it, outrank user scope in Claude Code 2.1.
async function higherClaudeScopes(target, config, directory, platform) {
  const shadows = [];
  const key = await claudeProjectKey(directory, platform);
  const project = isObject(config.projects) ? config.projects[key] : undefined;
  if (isObject(project) && isObject(project.mcpServers) && isObject(project.mcpServers[SERVER]))
    shadows.push({ scope: 'local', file: `${target} projects[${JSON.stringify(key)}]` });
  const files = await mcpJsonChain(directory);
  const declaring = await Promise.all(
    files.map(async file => {
      try {
        const servers = JSON.parse(await readFile(file, 'utf8')).mcpServers;
        return isObject(servers) && isObject(servers[SERVER]);
      } catch {
        return false;
      }
    }),
  );
  for (const [index, file] of files.entries())
    if (declaring[index]) shadows.push({ scope: 'project', file });
  return shadows;
}

function claudeShadowNotice(preview) {
  if (preview.shadows.length === 0) return '';
  const entries = preview.shadows.map(shadow =>
    shadow.scope === 'local'
      ? `the local-scope entry in ${shadow.file}`
      : `the .mcp.json entry in ${shadow.file} once approved`,
  );
  const listed =
    entries.length === 1
      ? entries[0]
      : `${entries.slice(0, -1).join(', ')} and ${entries[entries.length - 1]}`;
  return `In ${preview.directory} Claude Code still prefers ${listed} over this user-scope entry.\n`;
}

// Claude Code 2.1 reads .mcp.json from the launch directory's real path and
// every directory above it.
async function mcpJsonChain(directory) {
  const files = [];
  for (
    let current = (await realpathOrUndefined(directory)) ?? directory;
    ;
    current = path.dirname(current)
  ) {
    files.push(path.join(current, '.mcp.json'));
    if (path.dirname(current) === current) return files;
  }
}

// Claude Code 2.1 keys ~/.claude.json projects by the canonical git root of
// the launch directory, else by the directory itself, and on Windows with
// forward slashes. A worktree's key is its common git directory: the parent
// when that directory is named .git, else the directory itself (a bare
// repository, or a submodule's .git/modules/<name>).
async function claudeProjectKey(directory, platform = process.platform) {
  const real = (await realpathOrUndefined(directory)) ?? directory;
  const key = (await canonicalGitRoot(real)) ?? real;
  return platform === 'win32' ? key.split('\\').join('/') : key;
}

async function canonicalGitRoot(directory) {
  const git = await nearestGit(directory);
  if (git === undefined || git.common === undefined) return git && git.directory;
  return path.basename(git.common) === '.git' ? path.dirname(git.common) : git.common;
}

// The nearest directory holding .git, and for a linked worktree its own and the
// common git directory its .git file leads to.
async function nearestGit(current, usable = () => true) {
  const marker = path.join(current, '.git');
  let info;
  try {
    info = await stat(marker);
  } catch {}
  if (info !== undefined && info.isDirectory() && (await usable(marker)))
    return { directory: current };
  if (info !== undefined && info.isFile())
    return { directory: current, ...(await linkedGitDirectories(marker)) };
  const parent = path.dirname(current);
  return parent === current ? undefined : nearestGit(parent, usable);
}

async function linkedGitDirectories(marker) {
  try {
    const match = /^gitdir:\s*(.+?)\s*$/m.exec(await readFile(marker, 'utf8'));
    if (match === null) return undefined;
    const gitdir = path.resolve(path.dirname(marker), match[1]);
    const common = (await readFile(path.join(gitdir, 'commondir'), 'utf8')).trim();
    return { gitdir, common: await realpath(path.resolve(gitdir, common)) };
  } catch {
    return undefined;
  }
}

async function readClaudeConfig(target) {
  let source;
  try {
    source = await readFile(target, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
  let config;
  try {
    config = JSON.parse(source);
  } catch (error) {
    throw new Error(
      `Refusing to register into invalid Claude Code JSON at ${target}: ${error.message}`,
      {
        cause: error,
      },
    );
  }
  if (!isObject(config))
    throw new Error(`Refusing to register into invalid Claude Code configuration at ${target}.`);
  return config;
}

async function applyClaudeCode(claude, target, preview, replace, platform = process.platform) {
  if (preview.identical) return;
  if (preview.existing !== undefined && !replace) {
    throw new Error(
      'Claude Code already has a different user-scope frontier entry. Review the preview and rerun with --replace.',
    );
  }
  assertSpawnableClaude(claude, preview.desired, platform);
  const current = await readClaudeConfig(target);
  const now = isObject(current.mcpServers) ? current.mcpServers[SERVER] : undefined;
  if (JSON.stringify(now) !== preview.fingerprint) {
    throw new Error(
      `Claude Code frontier entry changed since preview; refusing to overwrite ${target}.`,
    );
  }
  let backup;
  try {
    backup = `${target}.frontier-backup-${new Date().toISOString().replace(/[:.]/g, '-')}`;
    await copyFile(target, backup);
    process.stdout.write(`Backup: ${backup}\n`);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    backup = undefined;
  }
  const options = { label: 'claude mcp', timeout: 60_000, env: process.env };
  const addJson = entry => ['mcp', 'add-json', '--scope', 'user', SERVER, JSON.stringify(entry)];
  if (preview.existing === undefined) {
    await run(claude, addJson(preview.desired), options);
    return;
  }
  await run(claude, ['mcp', 'remove', '--scope', 'user', SERVER], options);
  try {
    await run(claude, addJson(preview.desired), options);
  } catch (error) {
    let restored;
    try {
      await run(claude, addJson(preview.existing), options);
      restored = 'the previous entry was re-registered';
    } catch (restoreError) {
      restored = `re-registering the previous entry also failed (${restoreError.message})`;
    }
    throw new Error(
      `${error.message}\nThe previous user-scope frontier entry had already been removed with \`claude mcp remove\`; ${restored}. ` +
        (backup === undefined ? 'No backup was made.' : `Backup of ${target}: ${backup}`),
      { cause: error },
    );
  }
}

// On Windows, PATH lookup can resolve the npm `claude.cmd` shim. Spawning a
// batch file without a shell fails with EINVAL on current Node, and through
// cmd.exe the JSON argument is re-parsed, so refuse rather than use a shell.
function assertSpawnableClaude(claude, desired, platform) {
  if (platform !== 'win32' || !/\.(cmd|bat)$/i.test(claude)) return;
  throw new Error(
    `Claude Code CLI resolved to the batch shim ${claude}, which setup cannot pass a JSON argument through safely. ` +
      'Rerun with --claude pointing at claude.exe, or register the entry yourself in PowerShell:\n' +
      manualClaudeCommand(desired, platform),
  );
}

// Windows PowerShell 5.1 passes embedded double quotes to native programs
// unescaped, so a JSON argument arrives mangled; the Windows form carries no
// JSON and single-quotes every word PowerShell-style.
function manualClaudeCommand(desired, platform) {
  if (platform === 'win32') {
    const words = [desired.command, ...(desired.args || [])].map(
      // PowerShell also ends a single-quoted string at U+2018..U+201B.
      word => `'${String(word).replace(/['\u2018\u2019\u201A\u201B]/g, '$&$&')}'`,
    );
    return `claude mcp add --scope user ${SERVER} -- ${words.join(' ')}`;
  }
  const json = `'${JSON.stringify(desired).replace(/'/g, "'\\''")}'`;
  return `claude mcp add-json --scope user ${SERVER} ${json}`;
}

// Which file each client reads for MCP servers. Claude Code and Cursor
// locations are the ones those clients document; .agents/mcp.json is read by
// neither and reaches them only through a symlink at one of their paths.
// Codex is reported but never judged, so the exit code never depends on it.
const JUDGED_CLIENTS = new Set(['Claude Code', 'Cursor']);

function clientConfigLocations(root, home, projectKey, codex) {
  return [
    {
      client: 'Claude Code',
      command: 'claude',
      scope: 'project',
      repo: true,
      file: path.join(root, '.mcp.json'),
    },
    {
      client: 'Claude Code',
      command: 'claude',
      scope: 'user',
      file: path.join(home, '.claude.json'),
      claude: 'user',
    },
    {
      client: 'Claude Code',
      command: 'claude',
      scope: 'local',
      file: path.join(home, '.claude.json'),
      claude: 'local',
      key: projectKey,
    },
    {
      client: 'Cursor',
      command: 'cursor',
      scope: 'project',
      repo: true,
      file: path.join(root, '.cursor', 'mcp.json'),
    },
    {
      client: 'Cursor',
      command: 'cursor',
      scope: 'user',
      file: path.join(home, '.cursor', 'mcp.json'),
    },
    ...codex.projects,
    {
      client: 'Codex',
      command: 'codex',
      scope: 'user',
      file: codex.userFile,
      toml: true,
    },
  ];
}

// Codex reads .codex/config.toml in the start directory and in every directory
// above it up to the one holding .git, or in the start directory alone outside
// git. Each file counts only once trusted: the first `trust_level` among the
// file's own directory, that top directory and a linked worktree's main
// checkout decides, each looked up by its real path, then by the path as
// given. Trust given to any other parent does not count. Measured with Codex
// CLI 0.180.0 on macOS; what holds for Windows alone is read from its source.
async function codexLocations(start, root, home, environment, platform) {
  const userFile = path.join(
    path.resolve(start, environment.CODEX_HOME || path.join(home, '.codex')),
    'config.toml',
  );
  const userReal = await realpathOrUndefined(userFile);
  // A working directory reached through a link keeps that name on Windows only.
  const place = async directory =>
    platform === 'win32' ? directory : ((await realpathOrUndefined(directory)) ?? directory);
  const placedStart = await place(start);
  const placedRoot = await place(root);
  // Codex passes over a .git directory that holds no HEAD.
  const git = await nearestGit(placedStart, marker =>
    stat(path.join(marker, 'HEAD')).then(
      () => true,
      () => false,
    ),
  );
  const top = git === undefined ? placedStart : git.directory;
  const checkout = git === undefined ? undefined : await codexMainCheckout(git);
  const read = [];
  for (let current = placedStart; ; current = path.dirname(current)) {
    read.push(current);
    if (current === top) break;
  }
  const keys = async directory => [(await realpathOrUndefined(directory)) ?? directory, directory];
  const topKeys = await keys(top);
  const inherited = checkout === undefined ? topKeys : [...topKeys, ...(await keys(checkout))];
  const project = async (shown, directory, chained) => ({
    client: 'Codex',
    command: 'codex',
    scope: 'project',
    file: path.join(shown, '.codex', 'config.toml'),
    toml: true,
    trustKeys: read.includes(directory) ? [...(await keys(directory)), ...inherited] : undefined,
    top: topKeys[0],
    chained,
  });
  const projects = await Promise.all([
    project(root, placedRoot, false),
    ...read
      .filter(directory => directory !== placedRoot)
      .map(directory => project(directory, directory, true)),
  ]);
  // In a repository that is the home directory, this is the user file itself.
  const reals = await Promise.all(projects.map(({ file }) => realpathOrUndefined(file)));
  return {
    userFile,
    projects: projects.filter(
      (_, index) => reals[index] === undefined || reals[index] !== userReal,
    ),
  };
}

// The main checkout whose trust a linked worktree shares. Codex wants the
// worktree still registered where it stands, so a moved one shares nothing
// until `git worktree repair`.
async function codexMainCheckout({ directory, gitdir, common }) {
  if (common === undefined || path.basename(common) !== '.git') return undefined;
  try {
    const registered = (await readFile(path.join(gitdir, 'gitdir'), 'utf8')).trim();
    const checkout = await realpath(path.dirname(path.resolve(gitdir, registered)));
    return path.basename(registered) === '.git' && checkout === (await realpath(directory))
      ? path.resolve(gitdir, '..', '..', '..')
      : undefined;
  } catch {
    return undefined;
  }
}

// 'trusted', 'untrusted', 'not determined', or 'not read' for a file Codex
// does not look at from this start directory, and the directory that decided.
function codexTrustOf({ trustKeys, top }, user, platform) {
  if (trustKeys === undefined) return { trust: 'not read' };
  const levels = user.state === 'absent' ? new Map() : user.trust;
  if (levels === undefined) return { trust: 'not determined' };
  if (platform === 'win32' && levels.size > 0 && trustKeys.some(isVerbatimOnWindows))
    return { trust: 'not determined' };
  for (const directory of trustKeys) {
    const key = codexTrustKey(levels, directory, platform);
    if (key !== undefined) return { trust: levels.get(key), trustKey: directory };
  }
  return { trust: 'untrusted', trustKey: top };
}

// Windows folds ASCII case: the lower-case key wins, then the first in order.
function codexTrustKey(levels, directory, platform) {
  if (platform !== 'win32') return levels.has(directory) ? directory : undefined;
  const folded = foldAscii(directory);
  if (levels.has(folded)) return folded;
  let first;
  for (const key of levels.keys())
    if (foldAscii(key) === folded && (first === undefined || key < first)) first = key;
  return first;
}

function foldAscii(text) {
  return text.replace(/[A-Z]/g, letter => letter.toLowerCase());
}

// Codex keys these by the \\?\ form Rust gives them, which Node does not show:
// a network share, a path over 260 characters with that prefix, and a name DOS
// reserves or that ends in a dot or a space.
function isVerbatimOnWindows(directory) {
  return (
    directory.startsWith('\\\\') ||
    directory.length > 256 ||
    /[ .](?:\\|$)|\\(?:aux|con|nul|prn|com[1-9]|lpt[1-9])[ .]*(?:[.\\]|$)/i.test(directory)
  );
}

function codexReach({ trust, trustKey }, client, start, userFile) {
  if (trust === 'not read') return `not read by ${client} started in ${start}`;
  if (trust === 'trusted') return `project trusted in ${userFile}; read by ${client}`;
  if (trust === 'untrusted')
    return `${client} ignores this file until the project is trusted; ${userFile} does not trust ${trustKey}`;
  return `trust not determined from ${userFile}; ${client} ignores this file unless the project is trusted`;
}

const UNREAD_CANDIDATES = [path.join('.agents', 'mcp.json')];
const FAILED_STATES = new Set([
  'broken symlink',
  'unreadable',
  'invalid JSON',
  'not a JSON object',
  'frontier entry has no command',
]);

async function doctor(start, environment = process.env, platform = process.platform) {
  const root = await doctorRoot(path.resolve(start));
  const home = homeDirectory(environment);
  const projectKey = await claudeProjectKey(path.resolve(start), platform);
  const commands = ['claude', 'cursor', 'codex'];
  const found = await Promise.all(
    commands.map(command =>
      firstAccessible(commandCandidatesOnPath(command, environment, platform)),
    ),
  );
  const installed = Object.fromEntries(
    commands.map((command, index) => [command, found[index] !== undefined]),
  );
  const realRoot = (await realpathOrUndefined(root)) ?? root;
  const chained = (await mcpJsonChain(path.resolve(start)))
    .filter(file => file !== path.join(realRoot, '.mcp.json'))
    .map(file => {
      const relative = path.relative(realRoot, path.dirname(file));
      const repo =
        relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
      return {
        client: 'Claude Code',
        command: 'claude',
        scope: 'project',
        file,
        repo,
        chained: true,
      };
    });
  const codex = await codexLocations(path.resolve(start), root, home, environment, platform);
  const [rootMcpJson, ...others] = clientConfigLocations(root, home, projectKey, codex);
  const locations = [rootMcpJson, ...chained, ...others];
  const results = (
    await Promise.all(
      locations.map(async location => ({ location, ...(await inspectConfig(location)) })),
    )
  ).filter(result => !(result.location.chained && result.state === 'absent'));
  const codexUser = results.find(
    ({ location }) => location.client === 'Codex' && location.scope === 'user',
  );
  for (const result of results)
    if (result.location.client === 'Codex' && result.location.scope === 'project')
      Object.assign(result, codexTrustOf(result.location, codexUser, platform));
  const lines = [`Repository: ${root}`];
  const readTargets = new Map();
  const reachable = { 'Claude Code': [], Cursor: [], Codex: [] };
  const codexWaiting = new Set();
  let repoDeclares = false;
  const readFailures = { 'Claude Code': new Map(), Cursor: new Map(), Codex: new Map() };
  for (const result of results) {
    const { location } = result;
    if (result.real !== undefined && !readTargets.has(result.real))
      readTargets.set(result.real, location.file);
    const via = result.target !== undefined ? ` (-> ${result.target})` : '';
    const key = location.key === undefined ? '' : ` projects[${JSON.stringify(location.key)}]`;
    const reader = `${location.client} (${installed[location.command] ? 'installed' : 'not on PATH'})`;
    const ofCodexProject = location.client === 'Codex' && location.scope === 'project';
    const reach =
      ofCodexProject && result.state !== 'absent'
        ? codexReach(result, reader, path.resolve(start), codex.userFile)
        : `read by ${reader}`;
    lines.push(
      `  ${location.client} ${location.scope}: ${location.file}${key}${via} — ${describe(result)}; ${reach}`,
    );
    if (ofCodexProject && result.trust !== 'trusted') {
      if (result.declared) codexWaiting.add(result.trust);
      continue;
    }
    if (result.declared && !reachable[location.client].includes(location.scope))
      reachable[location.client].push(location.scope);
    if (location.repo && (result.declared || result.others.length > 0)) repoDeclares = true;
    if (FAILED_STATES.has(result.state) && JUDGED_CLIENTS.has(location.client))
      readFailures[location.client].set(location.file, result.state);
  }
  lines.push(
    `  Codex project scope: ${path.join('.codex', 'config.toml')} from the start directory up to the Git root, each once trusted; measured with Codex CLI 0.180.0 on macOS, not on Linux or Windows.`,
  );
  const candidates = await Promise.all(
    UNREAD_CANDIDATES.map(async relative => {
      const file = path.join(root, relative);
      return { file, result: await inspectConfig({ file }) };
    }),
  );
  for (const { file, result } of candidates) {
    if (result.state === 'absent') continue;
    if (result.declared || result.others.length > 0) repoDeclares = true;
    const via = result.target !== undefined ? ` (-> ${result.target})` : '';
    let reach = '';
    if (result.declared) {
      const reader = result.real === undefined ? undefined : readTargets.get(result.real);
      reach =
        reader === undefined
          ? '; Claude Code, Cursor and Codex do not read this path'
          : `; reached through the symlink at ${reader}`;
    }
    lines.push(`  ${file}${via} — ${describe(result)}${reach}`);
  }
  const failing = [];
  lines.push('Summary:');
  for (const client of ['Claude Code', 'Cursor', 'Codex']) {
    const command = locations.find(location => location.client === client).command;
    const state = installed[command] ? 'installed' : 'not on PATH';
    const scopes = reachable[client];
    const note = client === 'Codex' ? codexNote(codexWaiting) : '';
    lines.push(
      scopes.length > 0
        ? `  ${client} (${state}): frontier declared in ${scopes.join(', ')} scope${note}`
        : `  ${client} (${state}): no file checked here declares frontier${note}`,
    );
    if (
      JUDGED_CLIENTS.has(client) &&
      installed[command] &&
      scopes.length === 0 &&
      (repoDeclares || readFailures[client].size > 0)
    )
      failing.push(client);
  }
  if (reachable['Claude Code'].includes('project'))
    lines.push(
      '  Claude Code asks once per project before starting a .mcp.json server; check `claude mcp list` for Pending approval.',
    );
  else
    for (const file of await enablingFrontier(path.resolve(start), root, home, projectKey))
      lines.push(
        `  ${file}: enabledMcpjsonServers names frontier, but no .mcp.json checked here defines it; that approval starts nothing.`,
      );
  const failed = failing.length > 0;
  for (const client of failing)
    for (const [file, state] of readFailures[client])
      lines.push(
        state === 'frontier entry has no command'
          ? `  ${file}: frontier entry has no command; ${client} reads it.`
          : `  ${file} cannot be ${state === 'invalid JSON' || state === 'not a JSON object' ? 'parsed' : 'read'}; ${client} reads it.`,
      );
  if (failed && repoDeclares)
    lines.push(
      `  This repository expects frontier, but ${failing.join(' and ')} would start without it. Declare it in a file listed above or symlink one to the repository's entry.`,
    );
  return { text: `${lines.join('\n')}\n`, reachable, failing, failed, installed };
}

function codexNote(waiting) {
  if (waiting.has('untrusted'))
    return ' (project scope declares it, ignored until the project is trusted)';
  if (waiting.has('not determined'))
    return ' (project scope declares it, but its trust was not determined)';
  return '';
}

function describe(result) {
  const parts = [];
  if (result.state === 'declares') parts.push('declares frontier');
  else if (result.state === 'present') parts.push('no frontier entry');
  else
    parts.push(result.detail === undefined ? result.state : `${result.state} (${result.detail})`);
  for (const key of result.others)
    parts.push(`runs frontier-mcp under key "${key}", not "frontier"`);
  return parts.join('; ');
}

async function doctorRoot(start, current = start) {
  const markers = await Promise.all(
    ['.scratch', '.git'].map(async marker => {
      try {
        const info = await stat(path.join(current, marker));
        return marker === '.git' || info.isDirectory();
      } catch {
        return false;
      }
    }),
  );
  if (markers.some(Boolean)) return current;
  const parent = path.dirname(current);
  return parent === current ? start : doctorRoot(start, parent);
}

async function realpathOrUndefined(file) {
  try {
    return await realpath(file);
  } catch {
    return undefined;
  }
}

async function inspectConfig(location) {
  const base = { declared: false, others: [] };
  let target;
  try {
    if ((await lstat(location.file)).isSymbolicLink()) target = await readlink(location.file);
  } catch (error) {
    if (error.code === 'ENOENT') return { ...base, state: 'absent' };
    return { ...base, state: 'unreadable', detail: error.code };
  }
  const real = await realpathOrUndefined(location.file);
  const linked = { ...base, target, real };
  if (target !== undefined && real === undefined) return { ...linked, state: 'broken symlink' };
  let source;
  try {
    source = await readFile(location.file, 'utf8');
  } catch (error) {
    return { ...linked, state: 'unreadable', detail: error.code };
  }
  if (location.toml) {
    const state = codexFrontier(source);
    return { ...linked, state, declared: state === 'declares', trust: codexTrust(source) };
  }
  let config;
  try {
    config = JSON.parse(source);
  } catch {
    return { ...linked, state: 'invalid JSON' };
  }
  if (!isObject(config)) return { ...linked, state: 'not a JSON object' };
  let servers = config.mcpServers;
  if (location.claude === 'local') {
    const project = isObject(config.projects) ? config.projects[location.key] : undefined;
    servers = isObject(project) ? project.mcpServers : undefined;
  }
  if (!isObject(servers)) return { ...linked, state: 'present' };
  const entry = servers[SERVER];
  const declared =
    isObject(entry) && (typeof entry.command === 'string' || typeof entry.url === 'string');
  const others = Object.keys(servers).filter(
    key => key !== SERVER && runsFrontierMcp(servers[key]),
  );
  const state = declared
    ? 'declares'
    : entry === undefined
      ? 'present'
      : 'frontier entry has no command';
  return { ...linked, state, declared, others };
}

// Where Claude Code 2.1 records a .mcp.json approval: the launch directory's
// and repository's .claude/settings*.json, user settings, and local scope.
async function enablingFrontier(start, root, home, projectKey) {
  const files = [
    ...new Set(
      [start, root].flatMap(directory =>
        ['settings.json', 'settings.local.json'].map(name => path.join(directory, '.claude', name)),
      ),
    ),
    path.join(home, '.claude', 'settings.json'),
  ];
  const enabling = await Promise.all(
    files.map(async file => {
      try {
        return enablesFrontier(JSON.parse(await readFile(file, 'utf8')));
      } catch {
        return false;
      }
    }),
  );
  const found = files.filter((_, index) => enabling[index]);
  const claudeJson = path.join(home, '.claude.json');
  try {
    const projects = JSON.parse(await readFile(claudeJson, 'utf8')).projects;
    if (isObject(projects) && enablesFrontier(projects[projectKey]))
      found.push(`${claudeJson} projects[${JSON.stringify(projectKey)}]`);
  } catch {}
  return found;
}

function enablesFrontier(config) {
  return (
    isObject(config) &&
    Array.isArray(config.enabledMcpjsonServers) &&
    config.enabledMcpjsonServers.includes(SERVER)
  );
}

// A line scan of the TOML Codex reads, not a parser. Multi-line strings and
// arrays are skipped, and a multi-line inline table is read only on its first
// line. `complete` is false when a line, a key, a plain value or the end of the
// file did not read as expected, and the answer is then 'not determined'. It
// does not validate the rest: Codex can refuse a file this scan reads.
const TOML_KEY_PART = /\s*(?:"((?:[^"\\]|\\.)*)"|'([^']*)'|([A-Za-z0-9_-]+))\s*/y;
const TOML_PLAIN_VALUE =
  /^\s*(?:"(?:[^"\\]|\\.)*"|'[^']*'|true|false|[+-]?(?:inf|nan|\d[\w.:+-]*(?: \d[\w.:+-]*)?))\s*(?:#.*)?$/;
const TOML_OPENS = /^\s*(?:\[|\{|"""|''')/;
const CODEX_TARGET = ['mcp_servers', SERVER];
const UNCERTAIN = 'not determined; the line scan could not follow this file';

// A part whose escapes cannot be decoded is undefined.
function tomlKeyPath(text) {
  const parts = [];
  let index = 0;
  for (;;) {
    TOML_KEY_PART.lastIndex = index;
    const match = TOML_KEY_PART.exec(text);
    if (match === null) return undefined;
    parts.push(match[1] === undefined ? (match[2] ?? match[3]) : tomlUnescape(match[1]));
    index = TOML_KEY_PART.lastIndex;
    if (text[index] !== '.') return { parts, rest: text.slice(index) };
    index += 1;
  }
}

// JSON shares these escapes with TOML, which adds a few it rejects.
function tomlUnescape(text) {
  try {
    return JSON.parse(`"${text}"`);
  } catch {
    return undefined;
  }
}

function scanToml(source) {
  const headers = [];
  const entries = [];
  let complete = true;
  let table = [];
  const state = { depth: 0, string: undefined, broken: false };
  for (const line of source.split(/\r?\n/)) {
    if (state.depth > 0 || state.string !== undefined) {
      skipToml(line, state);
      continue;
    }
    const text = line.trim();
    if (text === '' || text[0] === '#') continue;
    if (text[0] === '[') {
      const array = text[1] === '[';
      const key = tomlKeyPath(text.slice(array ? 2 : 1));
      const end = array ? /^\]\]\s*(?:#.*)?$/ : /^\]\s*(?:#.*)?$/;
      if (key === undefined || !end.test(key.rest) || key.parts.includes(undefined)) {
        table = undefined;
        complete = false;
      } else {
        // An array of tables holds nothing looked for here.
        table = array ? ['[[', ...key.parts] : key.parts;
        headers.push(key.parts);
      }
      continue;
    }
    const key = tomlKeyPath(text);
    if (key === undefined || !key.rest.startsWith('=')) {
      complete = false;
      continue;
    }
    const value = key.rest.slice(1);
    if (!TOML_OPENS.test(value) && !TOML_PLAIN_VALUE.test(value)) complete = false;
    if (key.parts.includes(undefined)) complete = false;
    else if (table !== undefined) entries.push({ parts: [...table, ...key.parts], value });
    skipToml(value, state);
  }
  if (state.depth > 0 || state.string !== undefined || state.broken) complete = false;
  return { headers, entries, complete };
}

// Frontier is declared by a table, inline table or dotted keys once it has a
// string `command` or `url`. Codex refuses an entry where either is no string.
function codexFrontier(source) {
  const { headers, entries, complete } = scanToml(source);
  // A table under `frontier` counts too: one named `command` or `url` is no string.
  const tables = headers.filter(parts => parts.length > 2).map(parts => ({ parts, value: '' }));
  const found = new Set(
    [...entries, ...tables].map(({ parts, value }) => codexEntry(parts, value)),
  );
  if (!complete) return UNCERTAIN;
  if (found.has('invalid')) return 'frontier entry has no command';
  if (found.has('declares')) return 'declares';
  if (found.has('unknown')) return UNCERTAIN;
  const seen =
    found.has('seen') ||
    headers.some(parts => CODEX_TARGET.every((part, index) => parts[index] === part));
  return seen ? 'frontier entry has no command' : 'present';
}

function codexEntry(parts, value) {
  const shared = Math.min(parts.length, CODEX_TARGET.length);
  if (!CODEX_TARGET.slice(0, shared).every((part, index) => parts[index] === part))
    return undefined;
  if (parts.length > 2) {
    if (parts[2] !== 'command' && parts[2] !== 'url') return 'seen';
    return parts.length === 3 && /^\s*["']/.test(value) ? 'declares' : 'invalid';
  }
  const table = inlineTable(value);
  const found = new Set(
    table.entries.map(entry => codexEntry([...parts, ...entry.parts], entry.value)),
  );
  if (found.has('invalid')) return 'invalid';
  if (found.has('declares')) return 'declares';
  if (!table.complete || found.has('unknown')) return 'unknown';
  return parts.length === 2 || found.has('seen') ? 'seen' : undefined;
}

// Each project path in the user file with its trust_level, or undefined when
// the scan cannot tell. `project_root_markers` moves the directories Codex
// starts from, so it leaves every project's trust undetermined.
function codexTrust(source) {
  const { entries, complete } = scanToml(source);
  const levels = new Map();
  const visit = ({ parts, value }) => {
    if (parts[0] === 'project_root_markers') return false;
    if (parts[0] !== 'projects' || parts.length > 3) return true;
    if (parts.length === 3) {
      if (parts[2] !== 'trust_level') return true;
      const level = /^\s*(["'])(trusted|untrusted)\1\s*(?:#.*)?$/.exec(value);
      if (level !== null) levels.set(parts[1], level[2]);
      return level !== null;
    }
    const table = inlineTable(value);
    return (
      table.complete &&
      table.entries.every(entry => visit({ parts: [...parts, ...entry.parts], value: entry.value }))
    );
  };
  return complete && entries.every(visit) ? levels : undefined;
}

// `complete` is false for a value that is no inline table, or one that does
// not close on this line.
function inlineTable(value) {
  const entries = [];
  let index = value.length - value.trimStart().length;
  if (value[index] !== '{') return { entries, complete: false };
  index += 1;
  for (;;) {
    const key = tomlKeyPath(value.slice(index));
    if (key === undefined || !key.rest.startsWith('='))
      return { entries, complete: value.slice(index).trimStart().startsWith('}') };
    if (key.parts.includes(undefined)) return { entries, complete: false };
    const start = value.length - key.rest.length + 1;
    const end = tomlValueEnd(value, start);
    entries.push({ parts: key.parts, value: value.slice(start, end) });
    if (value[end] !== ',') return { entries, complete: value[end] === '}' };
    index = end + 1;
  }
}

function tomlValueEnd(text, start) {
  let depth = 0;
  let index = start;
  while (index < text.length) {
    const character = text[index];
    if (character === '"' || character === "'") {
      index = tomlStringEnd(text, index);
      continue;
    }
    if (character === '[' || character === '{') depth += 1;
    else if (character === ']' || character === '}') {
      if (depth === 0) return index;
      depth -= 1;
    } else if ((character === ',' && depth === 0) || character === '#') return index;
    index += 1;
  }
  return index;
}

// Past the end of the text when the string does not close on this line.
function tomlStringEnd(text, start) {
  const quote = text[start];
  const triple = quote.repeat(3);
  if (text.startsWith(triple, start)) {
    const end = multiLineStringEnd(text, start + 3, triple);
    return end === -1 ? text.length + 1 : end;
  }
  for (let index = start + 1; index < text.length; index += 1) {
    if (quote === '"' && text[index] === '\\') index += 1;
    else if (text[index] === quote) return index + 1;
  }
  return text.length + 1;
}

// Carries open brackets and an open multi-line string across lines.
function skipToml(text, state) {
  let index = 0;
  while (index < text.length) {
    if (state.string !== undefined) {
      index = multiLineStringEnd(text, index, state.string);
      if (index === -1) return;
      state.string = undefined;
      continue;
    }
    const character = text[index];
    if (character === '#') return;
    if (text.startsWith('"""', index) || text.startsWith("'''", index)) {
      state.string = text.slice(index, index + 3);
      index += 3;
      continue;
    }
    if (character === '"' || character === "'") {
      index = tomlStringEnd(text, index);
      if (index > text.length) state.broken = true;
      continue;
    }
    if (character === '[' || character === '{') state.depth += 1;
    else if ((character === ']' || character === '}') && state.depth > 0) state.depth -= 1;
    index += 1;
  }
}

// Up to two quotes may stand right before the closing three.
function multiLineStringEnd(text, start, delimiter) {
  for (let index = start; index < text.length; index += 1) {
    if (delimiter === '"""' && text[index] === '\\') index += 1;
    else if (text.startsWith(delimiter, index)) {
      let end = index + 3;
      while (end < index + 5 && text[end] === delimiter[0]) end += 1;
      return end;
    }
  }
  return -1;
}

function runsFrontierMcp(entry) {
  if (!isObject(entry)) return false;
  const words = [entry.command, ...(Array.isArray(entry.args) ? entry.args : [])];
  return words.some(
    word => typeof word === 'string' && /(^|[\\/@\s])frontier-mcp(@|$|[\\/\s])/.test(word),
  );
}

// The check script imports these private helpers to force a fingerprint race
// and a broken protocol without adding command-line switches for test cases.
module.exports = {
  testing: {
    applyClaudeCode,
    assertSpawnableClaude,
    applyConfig,
    cursorConfigPath,
    doctor,
    claudeShadowNotice,
    manualClaudeCommand,
    prepareClaudeCode,
    printPreview,
    discoverManagedRuntimes,
    durableLaunch,
    prepareConfig,
    protocolCheck,
    resolveAlternativeRuntimes,
    selectManagedRuntime,
    selectRuntime,
    stableRuntimePath,
    supportsRange,
    verifyLaunch,
    windowsLaunchWrapper,
  },
};
