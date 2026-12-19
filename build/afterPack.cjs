const fs = require('fs')
const path = require('path')

/**
 * Keep only the target OS native binaries for onnxruntime-node so Windows builds
 * never carry macOS dylibs and macOS builds never carry Windows DLLs.
 */
exports.default = async function afterPack(context) {
  const targetOs = context.electronPlatformName // 'win32' | 'darwin' | 'linux'
  const resourcesDir =
    targetOs === 'darwin'
      ? path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`, 'Contents', 'Resources')
      : path.join(context.appOutDir, 'resources')

  const binRoot = path.join(
    resourcesDir,
    'app.asar.unpacked',
    'node_modules',
    'onnxruntime-node',
    'bin',
    'napi-v6',
  )

  if (!fs.existsSync(binRoot)) return

  for (const entry of fs.readdirSync(binRoot)) {
    if (entry !== targetOs) {
      fs.rmSync(path.join(binRoot, entry), { recursive: true, force: true })
    }
  }
}
