import fs from 'node:fs';
import path from 'node:path';

// Forbidden patterns checking zero coupling or imports from Alenout / lenout-cloud
const FORBIDDEN_IMPORT_PATTERNS = [
  /@arlay/i,
  /from\s+['"][^'"]*lenout-cloud/i,
  /from\s+['"][^'"]*Alenout\s+Project/i,
  /from\s+['"]\.\.\/\.\.\/\.\.\//,
  /require\(['"][^'"]*lenout-cloud/i,
  /require\(['"][^'"]*Alenout\s+Project/i,
  /lencon/i
];

const SCAN_ROOTS = ['mochi', 'mochi-cloud'];
const IGNORED_DIRS = new Set(['node_modules', '.git', 'dist', 'dist-studio', 'dist-create', 'dist-admin', '.wrangler', '.tmp', 'coverage', 'android', 'ios']);

let violationCount = 0;
let fileCount = 0;

function scanDirectory(dirPath) {
  if (!fs.existsSync(dirPath)) {
    return;
  }

  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);

    if (entry.isSymbolicLink()) {
      console.error(`Decoupling violation: Symlink detected at ${fullPath}`);
      violationCount++;
      continue;
    }

    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        scanDirectory(fullPath);
      }
    } else if (/\.(ts|tsx|js|mjs|cjs|json|sql)$/.test(entry.name)) {
      fileCount++;
      const content = fs.readFileSync(fullPath, 'utf8');

      for (const pattern of FORBIDDEN_IMPORT_PATTERNS) {
        if (pattern.test(content)) {
          console.error(`Decoupling violation in ${fullPath}: matches forbidden pattern ${pattern}`);
          violationCount++;
        }
      }
    }
  }
}

console.log('Running Mochi Project decoupling and anti-leak verification...');
for (const target of SCAN_ROOTS) {
  scanDirectory(target);
}

// Each app entry must load only its own stylesheet layers. The Player has its
// own --mochi-*/--player-* tokens; Studio's --studio-* stylesheets must never
// ship in the player bundle (and vice versa).
const ENTRY_STYLE_ISOLATION = [
  {
    file: 'mochi/src/apps/player/main.tsx',
    forbidden: /styles\/studio-(theme|motion|presets|tokens)\.css/
  },
  {
    file: 'mochi/apps/studio/main.tsx',
    forbidden: /styles\/player-(tokens|fullscreen|dialog)\.css/
  },
  {
    file: 'mochi/apps/create/main.tsx',
    forbidden: /styles\/player-(tokens|fullscreen|dialog)\.css/
  },
  {
    file: 'mochi/apps/admin/main.tsx',
    forbidden: /styles\/studio-(theme|motion|presets|tokens)\.css/
  }
];
for (const rule of ENTRY_STYLE_ISOLATION) {
  if (!fs.existsSync(rule.file)) continue;
  const content = fs.readFileSync(rule.file, 'utf8');
  if (rule.forbidden.test(content)) {
    console.error(`Decoupling violation in ${rule.file}: imports the other app's stylesheet (${rule.forbidden})`);
    violationCount++;
  }
}

if (violationCount > 0) {
  console.error(`Decoupling check FAILED: ${violationCount} violation(s) found.`);
  process.exit(1);
} else {
  console.log(`Decoupling check PASSED: ${fileCount} files scanned, zero violations.`);
}
