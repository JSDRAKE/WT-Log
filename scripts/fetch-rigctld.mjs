#!/usr/bin/env node
// Fetches rigctld (hamlib) binaries into resources/rigctld/<platform>-<arch>/.
// Run before packaging: `pnpm fetch:rigctld` (CI does this on every OS).
// Layout per platform dir:
//   win32-x64/   rigctld.exe + *.dll + license files   (flat)
//   linux-x64/   rigctld + lib/*.so* + LICENSE-hamlib.txt
//   darwin-*/    rigctld + lib/*.dylib + LICENSE-hamlib.txt
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT_ROOT = path.join(ROOT, 'resources', 'rigctld')
const HAMLIB_VERSION = '4.7.2'
const plat = `${process.platform}-${process.arch}`
const outDir = path.join(OUT_ROOT, plat)

const run = (cmd, opts = {}) => execSync(cmd, { stdio: 'inherit', shell: true, cwd: ROOT, ...opts })

function fetchWindows() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hamlib-'))
  const zip = path.join(tmp, 'hamlib.zip')
  const url = `https://github.com/Hamlib/Hamlib/releases/download/${HAMLIB_VERSION}/hamlib-w64-${HAMLIB_VERSION}.zip`
  console.log(`[fetch-rigctld] downloading ${url}`)
  run(`curl -sL -o "${zip}" "${url}"`)
  run(`tar -xf "${zip}" -C "${tmp}"`)
  const src = path.join(tmp, `hamlib-w64-${HAMLIB_VERSION}`)
  fs.mkdirSync(outDir, { recursive: true })
  for (const f of [
    'bin/rigctld.exe',
    'bin/libhamlib-4.dll',
    'bin/libusb-1.0.dll',
    'bin/libgcc_s_seh-1.dll',
    'bin/libwinpthread-1.dll',
    'COPYING.txt',
    'COPYING.LIB.txt',
    'LICENSE.txt'
  ]) {
    fs.copyFileSync(path.join(src, f), path.join(outDir, path.basename(f)))
  }
  fs.rmSync(tmp, { recursive: true, force: true })
  console.log(`[fetch-rigctld] windows binaries -> ${outDir}`)
}

// Shared libs we never bundle: provided by every Linux userland.
const LINUX_SYSTEM_LIBS = new Set([
  'linux-vdso',
  'ld-linux',
  'libc.so',
  'libm.so',
  'libpthread',
  'libdl',
  'librt',
  'libutil',
  'libresolv',
  'libanl',
  'ld64.so'
])

function collectLinuxLibs() {
  const ldd = execSync('ldd /usr/bin/rigctld', { encoding: 'utf8' })
  const libs = []
  for (const line of ldd.split('\n')) {
    const m = line.match(/=>\s+(\/\S+)/)
    const p = m ? m[1] : line.trim().startsWith('/') ? line.trim().split(/\s/)[0] : null
    if (!p || LINUX_SYSTEM_LIBS.some((s) => path.basename(p).startsWith(s))) continue
    libs.push(p)
  }
  return [...new Set(libs)]
}

function fetchLinux() {
  run('sudo apt-get update -qq && sudo apt-get install -y -qq libhamlib-utils')
  fs.mkdirSync(path.join(outDir, 'lib'), { recursive: true })
  fs.copyFileSync('/usr/bin/rigctld', path.join(outDir, 'rigctld'))
  fs.chmodSync(path.join(outDir, 'rigctld'), 0o755)
  for (const lib of collectLinuxLibs()) {
    fs.copyFileSync(lib, path.join(outDir, 'lib', path.basename(lib)))
    console.log(`[fetch-rigctld] bundled ${path.basename(lib)}`)
  }
  for (const pkg of ['libhamlib-utils', 'libhamlib4t64']) {
    const c = `/usr/share/doc/${pkg}/copyright`
    if (fs.existsSync(c)) {
      fs.copyFileSync(c, path.join(outDir, 'LICENSE-hamlib.txt'))
      break
    }
  }
  console.log(`[fetch-rigctld] linux binaries -> ${outDir}`)
}

// macOS: brew hamlib installs to /opt/homebrew (arm64) or /usr/local (intel).
// We rewrite install names to @loader_path/../lib so the binary is portable.
function fetchDarwin() {
  run('brew install hamlib')
  const brewPrefix = execSync('brew --prefix', { encoding: 'utf8' }).trim()
  const rig = path.join(brewPrefix, 'bin', 'rigctld')
  if (!fs.existsSync(rig)) throw new Error(`rigctld not found at ${rig}`)
  fs.mkdirSync(path.join(outDir, 'lib'), { recursive: true })
  fs.copyFileSync(rig, path.join(outDir, 'rigctld'))
  fs.chmodSync(path.join(outDir, 'rigctld'), 0o755)

  const otool = (f) =>
    execSync(`otool -L "${f}"`, { encoding: 'utf8' })
      .split('\n')
      .slice(1)
      .map((l) => l.trim().split(/\s+/)[0])
      .filter((p) => p && !p.startsWith('/usr/lib/') && !p.startsWith('/System/'))

  const queue = [path.join(outDir, 'rigctld')]
  const seen = new Set()
  while (queue.length) {
    const f = queue.pop()
    for (const dep of otool(f)) {
      const base = path.basename(dep)
      const dest = path.join(outDir, 'lib', base)
      const src = dep.startsWith('/') ? dep : path.join(brewPrefix, 'lib', base)
      const real = fs.existsSync(src) ? src : dep
      if (!fs.existsSync(real)) {
        console.warn(`[fetch-rigctld] missing dep ${dep}`)
        continue
      }
      if (!seen.has(base)) {
        seen.add(base)
        fs.copyFileSync(real, dest)
        fs.chmodSync(dest, 0o755)
        queue.push(dest)
      }
      const id = execSync(`otool -D "${dest}"`, { encoding: 'utf8' })
        .trim()
        .split('\n')
        .pop()
        .trim()
      run(`install_name_tool -change "${dep}" "@loader_path/../lib/${base}" "${f}"`)
      void id
    }
  }
  run(`install_name_tool -add_rpath "@loader_path/../lib" "${path.join(outDir, 'rigctld')}"`)
  for (const lib of fs.readdirSync(path.join(outDir, 'lib'))) {
    const lp = path.join(outDir, 'lib', lib)
    try {
      run(`install_name_tool -add_rpath "@loader_path" "${lp}"`)
    } catch {
      /* not a dylib we can edit */
    }
  }
  try {
    const doc = path.join(brewPrefix, 'share', 'doc', 'hamlib')
    const files = fs.existsSync(doc) ? fs.readdirSync(doc) : []
    const lic = files.find((f) => /licen[cs]e|copying/i.test(f))
    if (lic) fs.copyFileSync(path.join(doc, lic), path.join(outDir, 'LICENSE-hamlib.txt'))
  } catch {
    /* license optional */
  }
  console.log(`[fetch-rigctld] macOS binaries -> ${outDir}`)
}

fs.mkdirSync(outDir, { recursive: true })
if (process.platform === 'win32') fetchWindows()
else if (process.platform === 'linux') fetchLinux()
else if (process.platform === 'darwin') fetchDarwin()
else {
  console.log(`[fetch-rigctld] unsupported platform ${plat} — skipped`)
  process.exit(0)
}
