export { PLUGIN_PACKAGES } from './generated-registry'
import { PLUGIN_PACKAGES } from './generated-registry'

export function installedPluginNames(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name !== '')
}

export function registerInstalledPlugins(names: readonly string[]): void {
  for (const name of names) {
    const register = PLUGIN_PACKAGES[name]
    if (!register) {
      console.warn(
        `[plugins] NEXT_PUBLIC_VEODYN_PLUGINS names "${name}", which this build does not ` +
          `contain. Known packages: ${Object.keys(PLUGIN_PACKAGES).join(', ')}. Ignoring it.`
      )
      continue
    }
    register()
  }
}

registerInstalledPlugins(installedPluginNames(process.env.NEXT_PUBLIC_VEODYN_PLUGINS))
