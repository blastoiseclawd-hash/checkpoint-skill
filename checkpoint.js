#!/usr/bin/env node
/**
 * Checkpoint — Compression survival for AI agents.
 * Captures current work state before context dies.
 * 
 * Usage:
 *   node checkpoint.js "what I just did"
 *   node checkpoint.js "what I did" --learned "key insight" --next "what to do"
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// --- Configuration ---
const WORKSPACE = findWorkspace();
const MEMORY_DIR = path.join(WORKSPACE, 'memory');
const HEARTBEAT_PATH = path.join(MEMORY_DIR, 'heartbeat-state.json');

// --- Helpers (pure functions, no side effects) ---

function findWorkspace() {
  // Walk up from script location looking for MEMORY.md or .git
  let dir = path.resolve(__dirname, '../..');
  for (let i = 0; i < 5; i++) {
    if (fs.existsSync(path.join(dir, 'MEMORY.md')) || fs.existsSync(path.join(dir, '.git'))) {
      return dir;
    }
    dir = path.dirname(dir);
  }
  return process.cwd();
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function timestamp() {
  return new Date().toISOString().slice(11, 19) + ' UTC';
}

function parseArgs(argv) {
  const args = argv.slice(2);
  const result = { description: '', learned: '', next: '' };
  
  let i = 0;
  const descParts = [];
  
  while (i < args.length) {
    if (args[i] === '--learned' && args[i + 1]) {
      result.learned = args[i + 1];
      i += 2;
    } else if (args[i] === '--next' && args[i + 1]) {
      result.next = args[i + 1];
      i += 2;
    } else {
      descParts.push(args[i]);
      i++;
    }
  }
  
  result.description = descParts.join(' ');
  return result;
}

function captureState() {
  const state = {};
  
  // Heartbeat state
  try {
    const hb = JSON.parse(fs.readFileSync(HEARTBEAT_PATH, 'utf8'));
    state.streak = hb.streak || 0;
    state.currentWork = hb.currentWork || 'unknown';
  } catch {
    state.streak = '?';
    state.currentWork = 'unknown';
  }
  
  // Disk usage
  try {
    const df = execSync('df -h /home/ubuntu 2>/dev/null | tail -1', { encoding: 'utf8' });
    state.disk = df.trim().split(/\s+/)[4] || '?';
  } catch {
    state.disk = '?';
  }
  
  // Git status
  try {
    const status = execSync(`cd "${WORKSPACE}" && git status --porcelain 2>/dev/null`, { encoding: 'utf8' });
    const lines = status.trim().split('\n').filter(Boolean);
    state.uncommitted = lines.length;
  } catch {
    state.uncommitted = '?';
  }
  
  return state;
}

function formatCheckpoint(args, state) {
  const lines = [`\n## Checkpoint — ${timestamp()}`];
  
  if (args.description) lines.push(`**Did:** ${args.description}`);
  if (args.learned) lines.push(`**Learned:** ${args.learned}`);
  if (args.next) lines.push(`**Next:** ${args.next}`);
  
  const stateParts = [];
  if (state.streak !== '?') stateParts.push(`Streak ${state.streak}`);
  if (state.disk !== '?') stateParts.push(`disk ${state.disk}`);
  if (state.uncommitted !== '?') stateParts.push(`${state.uncommitted} uncommitted files`);
  
  if (stateParts.length > 0) {
    lines.push(`**State:** ${stateParts.join(', ')}`);
  }
  
  return lines.join('\n');
}

function getDailyLogPath() {
  return path.join(MEMORY_DIR, `${today()}.md`);
}

// --- Main ---

function main() {
  const args = parseArgs(process.argv);
  
  if (!args.description) {
    console.log('Usage: checkpoint.js "what I just did" [--learned "insight"] [--next "todo"]');
    console.log('');
    console.log('Examples:');
    console.log('  checkpoint.js "Studied X algorithm mechanics"');
    console.log('  checkpoint.js "Built x.js tool" --learned "OAuth signing needs sorted params" --next "Add tests"');
    process.exit(1);
  }
  
  const state = captureState();
  const entry = formatCheckpoint(args, state);
  const logPath = getDailyLogPath();
  
  // Ensure memory directory exists
  if (!fs.existsSync(MEMORY_DIR)) {
    fs.mkdirSync(MEMORY_DIR, { recursive: true });
  }
  
  // Append to daily log
  fs.appendFileSync(logPath, entry + '\n');
  
  console.log(`💾 Checkpoint saved to ${path.basename(logPath)}`);
  console.log(entry.trim());
}

main();
