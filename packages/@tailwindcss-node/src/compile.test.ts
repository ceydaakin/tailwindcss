import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, expect, test } from 'vitest'
import { compile } from './compile'

let dirs: string[] = []

afterEach(async () => {
  await Promise.all(dirs.map((dir) => fs.rm(dir, { recursive: true, force: true })))
  dirs = []
})

async function createTempDir() {
  let dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'tw-compile-')))
  dirs.push(dir)
  return dir
}

// https://github.com/tailwindlabs/tailwindcss/issues/20801
test('imported stylesheets are reported through symlinks and by their real path', async () => {
  let base = await createTempDir()

  // A pnpm-like layout: `node_modules/dep-css` links to the versioned store directory
  let realDir = path.join(base, 'node_modules/.pnpm/dep-css@1.0.0/node_modules/dep-css')
  await fs.mkdir(realDir, { recursive: true })
  await fs.writeFile(path.join(realDir, 'package.json'), JSON.stringify({ style: 'index.css' }))
  await fs.writeFile(path.join(realDir, 'index.css'), '.marker { color: red; }')
  await fs.symlink(realDir, path.join(base, 'node_modules/dep-css'), 'dir')

  let dependencies: string[] = []
  await compile('@import "dep-css";', {
    base,
    onDependency: (dep) => dependencies.push(dep),
  })

  expect(dependencies).toContain(path.join(realDir, 'index.css'))
  expect(dependencies).toContain(path.join(base, 'node_modules/dep-css/index.css'))
})

test('imported stylesheets without symlinks are reported once', async () => {
  let base = await createTempDir()

  let dir = path.join(base, 'node_modules/dep-css')
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(path.join(dir, 'package.json'), JSON.stringify({ style: 'index.css' }))
  await fs.writeFile(path.join(dir, 'index.css'), '.marker { color: red; }')

  let dependencies: string[] = []
  await compile('@import "dep-css";', {
    base,
    onDependency: (dep) => dependencies.push(dep),
  })

  expect(dependencies).toEqual([path.join(dir, 'index.css')])
})
