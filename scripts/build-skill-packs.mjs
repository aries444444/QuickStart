import fs from 'node:fs'
import path from 'node:path'
import JSZip from 'jszip'

const ROOT = path.resolve(import.meta.dirname, '..')
const SKILL_PACKS_DIR = path.join(ROOT, 'skill-packs')
const RAW_BASE = 'https://raw.githubusercontent.com/aries444444/QuickStart/main/skill-packs'

// Curriculum ordering: Math (14) -> Physics (4) -> CS (5) -> Economics & Finance (3) -> Biomed (2)
const PREFERRED_ORDER = [
  'math-calculus',
  'math-linear-algebra',
  'math-ode-pde',
  'math-discrete-combinatorics',
  'math-probability-statistics',
  'math-real-analysis',
  'math-complex-analysis',
  'math-abstract-algebra',
  'math-topology',
  'math-measure-theory',
  'math-functional-analysis',
  'math-differential-geometry',
  'math-stochastic-processes',
  'math-convex-optimization',
  'physics-mechanics',
  'physics-electromagnetism',
  'physics-thermodynamics-statmech',
  'physics-quantum-mechanics',
  'cs-algorithms-os',
  'cs-systems-architecture',
  'cs-networks-databases',
  'cs-machine-learning-dl',
  'cs-compilers-distributed',
  'econ-micro-macro',
  'econ-econometrics',
  'econ-corporate-asset-pricing',
  'biomed-molecular-cell',
  'biomed-biochem-physiology',
]

const VALID_DISCIPLINES = new Set([
  'general',
  'math',
  'physics',
  'cs',
  'economics',
  'biomed',
  'humanities',
])

function collectFiles(baseDir, currentDir = baseDir) {
  const out = []
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const full = path.join(currentDir, entry.name)
    if (entry.isDirectory()) {
      out.push(...collectFiles(baseDir, full))
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, full).replace(/\\/g, '/')
      out.push({ rel, full })
    }
  }
  return out.sort((a, b) => a.rel.localeCompare(b.rel, 'en', { numeric: true }))
}

async function buildAll() {
  const entries = fs
    .readdirSync(SKILL_PACKS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
    .map((d) => d.name)

  entries.sort((a, b) => {
    const ia = PREFERRED_ORDER.indexOf(a)
    const ib = PREFERRED_ORDER.indexOf(b)
    if (ia !== -1 && ib !== -1) return ia - ib
    if (ia !== -1) return -1
    if (ib !== -1) return 1
    return a.localeCompare(b, 'en')
  })

  const registry = []

  for (const dirName of entries) {
    const packDir = path.join(SKILL_PACKS_DIR, dirName)
    const manifestPath = path.join(packDir, 'manifest.json')
    if (!fs.existsSync(manifestPath)) {
      throw new Error(`Missing manifest.json in skill-packs/${dirName}`)
    }

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8').replace(/^\uFEFF/, ''))
    if (!manifest.id || manifest.id !== dirName) {
      throw new Error(`manifest.id (${manifest.id}) must match directory name (${dirName})`)
    }
    if (!manifest.name || !manifest.version || !VALID_DISCIPLINES.has(manifest.discipline)) {
      throw new Error(`Invalid manifest fields in ${dirName}`)
    }
    if (!Array.isArray(manifest.sources) || manifest.sources.length === 0) {
      throw new Error(`Missing sources in ${dirName}/manifest.json`)
    }
    for (const s of manifest.sources) {
      if (!s.title || !s.url || !/^https?:\/\//i.test(s.url)) {
        throw new Error(`Invalid source entry in ${dirName}: ${JSON.stringify(s)}`)
      }
    }

    const files = collectFiles(packDir)
    const hasSkillMd = files.some((f) => f.rel === 'SKILL.md')
    const chapterFiles = files.filter((f) => /^chapters\/.+\.md$/i.test(f.rel))
    if (!hasSkillMd || chapterFiles.length === 0) {
      throw new Error(`${dirName} must contain SKILL.md and at least one chapters/*.md`)
    }

    const zip = new JSZip()
    for (const f of files) {
      const content = fs.readFileSync(f.full, 'utf8')
      if (!content.trim()) {
        throw new Error(`Empty file in ${dirName}/${f.rel}`)
      }
      zip.file(f.rel, content)
    }

    const zipBuffer = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 9 },
    })
    const zipPath = path.join(SKILL_PACKS_DIR, `${dirName}.zip`)
    fs.writeFileSync(zipPath, zipBuffer)

    // Verify archive opens cleanly
    const checkZip = await JSZip.loadAsync(zipBuffer)
    const zippedCount = Object.values(checkZip.files).filter((z) => !z.dir).length
    if (zippedCount !== files.length) {
      throw new Error(`ZIP integrity mismatch for ${dirName}: expected ${files.length}, got ${zippedCount}`)
    }

    const sizeKb = Number((zipBuffer.byteLength / 1024).toFixed(2))
    registry.push({
      id: manifest.id,
      name: manifest.name,
      version: manifest.version,
      discipline: manifest.discipline,
      description: manifest.description,
      sources: manifest.sources,
      downloadUrl: `${RAW_BASE}/${manifest.id}.zip`,
      sizeKb,
    })

    console.log(
      `OK  ${dirName.padEnd(30)} ${String(chapterFiles.length).padStart(2)} chapters  ${String(sizeKb).padStart(6)} KB  ${manifest.name}`,
    )
  }

  const registryPath = path.join(SKILL_PACKS_DIR, 'registry.json')
  fs.writeFileSync(registryPath, `${JSON.stringify(registry, null, 2)}\n`, 'utf8')
  console.log(`\nWrote ${registry.length} packs to skill-packs/registry.json`)
}

buildAll().catch((err) => {
  console.error(err)
  process.exit(1)
})
