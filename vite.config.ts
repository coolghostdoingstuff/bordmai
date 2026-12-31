import { createHash } from 'node:crypto'
import { copyFileSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'

/** All files under `dir`, as paths beginning with a slash. */
const under = (dir: string) => readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`.slice(dir.length)).toSorted()

/** Changes when any of the files does. */
function versionOf(dir: string, files: string[]) {
  const version = createHash('sha256')
  for (const f of files) version.update(f).update(readFileSync(dir + f))
  return version.digest('hex').slice(0, 12)
}

const DEV_READER = '/card-reader'

/**
 * Writes sw.js with the names of our files and their version. The card reader gets a folder with its own version in the
 * name, so that its code and its weights can never come from two versions.
 */
function offline(reader: string): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    writeBundle({ dir }) {
      renameSync(dir + DEV_READER, dir + reader)
      copyFileSync('src/fonts/LICENSE', `${dir}/assets/ibm-plex-sans-thai-LICENSE.txt`)
      const trial = `${dir}/trial/trial.mjs`
      writeFileSync(trial, readFileSync(trial, 'utf8').replaceAll(`"${DEV_READER}/`, `"${reader}/`))
      // The trial page of the camera is not part of the app.
      const all = under(dir!).filter((f) => f !== '/sw.js' && !f.startsWith('/trial/'))
      const camera = all.filter((f) => f.startsWith(`${reader}/`)), files = all.filter((f) => !camera.includes(f))
      const code = readFileSync('src/sw.js', 'utf8')
      writeFileSync(`${dir}/sw.js`, code.replace('FILES', JSON.stringify(files)).replace('CAMERA', JSON.stringify(camera)).replace('VERSION', versionOf(dir!, files)))
    },
  }
}

export default defineConfig(({ command }) => {
  const source = `public${DEV_READER}`, reader = command === 'build' ? `${DEV_READER}-${versionOf(source, under(source))}` : DEV_READER
  return {
    plugins: [offline(reader)],
    define: { 'import.meta.env.CARD_READER': JSON.stringify(reader) },
    build: { target: ['safari16.0', 'chrome111'] },
  }
})
