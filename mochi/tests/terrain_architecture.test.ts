import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const src = fileURLToPath(new URL('../src/', import.meta.url));
const terrain = join(src, 'engine', 'terrain');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(file);
    return /\.tsx?$/.test(file) ? [file] : [];
  });
}

// Check emitted JS so erased contracts such as "import type { StudioObject }" stay legal.
function dependencies(file: string): string[] {
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    fileName: file,
    compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext }
  });
  return ts.preProcessFile(outputText).importedFiles.flatMap(({ fileName }) => {
    if (!fileName.startsWith('.') && !fileName.startsWith('@/')) return [];
    const base = fileName.startsWith('@/') ? resolve(src, fileName.slice(2)) : resolve(dirname(file), fileName);
    const target = [base + '.ts', base + '.tsx', join(base, 'index.ts'), join(base, 'index.tsx'), base].find(existsSync);
    if (!target) throw new Error(relative(src, file) + ' cannot resolve ' + fileName);
    return [target];
  });
}

const files = sourceFiles(terrain);
const graph = new Map(files.map(file => [file, dependencies(file)]));
const label = (file: string) => relative(src, file).split(sep).join('/');

describe('Shared Terrain engine', () => {
  it('keeps the editor and app entry points out of terrain runtime imports', () => {
    expect(graph.size).toBeGreaterThan(0);
    for (const [file, imports] of graph) {
      for (const target of imports) {
        expect(label(target), label(file)).not.toMatch(/^(engine\/studio|components|pages|apps)\//);
      }
    }
    const studio = readdirSync(join(src, 'engine/studio'));
    expect(studio.filter(name => /^terrain[A-Z].*\.tsx?$/.test(name))).toEqual([]);
  });

  it('has no runtime cycles between terrain modules', () => {
    const complete = new Set<string>();
    const stack: string[] = [];
    function visit(file: string) {
      if (complete.has(file) || !graph.has(file)) return;
      const start = stack.indexOf(file);
      if (start !== -1) throw new Error([...stack.slice(start), file].map(label).join(' → '));
      stack.push(file);
      for (const target of graph.get(file)!) visit(target);
      stack.pop();
      complete.add(file);
    }
    for (const file of files) visit(file);
  });
});
