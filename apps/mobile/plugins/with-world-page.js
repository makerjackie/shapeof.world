/**
 * iOS: puts runtime-dist/www into the app as one folder, keeping the paths inside it. Android does the same through
 * modules/world-stage/android/build.gradle.
 */
const fs = require('node:fs')
const path = require('node:path')
const { withXcodeProject, IOSConfig } = require('expo/config-plugins')

module.exports = (config) => withXcodeProject(config, (config) => {
  const project = config.modResults, folder = '../runtime-dist/www'
  if (!fs.existsSync(path.join(config.modRequest.platformProjectRoot, folder, 'index.html'))) {
    throw new Error('runtime-dist/www is missing. Run `pnpm runtime` in apps/mobile first.')
  }
  const references = project.pbxFileReferenceSection()
  if (Object.values(references).some((file) => typeof file === 'object' && file.path?.includes(folder))) return config
  IOSConfig.XcodeUtils.ensureGroupRecursively(project, 'Resources')
  const file = project.addResourceFile(folder, { target: project.getFirstTarget().uuid, lastKnownFileType: 'folder' }, project.findPBXGroupKey({ name: 'Resources' }))
  if (!file) throw new Error('Could not add runtime-dist/www to the Xcode project')
  Object.assign(references[file.fileRef], { lastKnownFileType: 'folder', name: 'www', path: `"${folder}"`, sourceTree: 'SOURCE_ROOT' })
  for (const key of ['explicitFileType', 'fileEncoding']) delete references[file.fileRef][key]
  return config
})
