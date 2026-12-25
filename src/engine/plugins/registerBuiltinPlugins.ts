import { defaultComponentRegistry, type ComponentRegistry } from '../registry/ComponentRegistry';
import { trafficPlugin } from './trafficPlugin';

let initialized = false;

export function registerBuiltinPlugins(
  registry: ComponentRegistry = defaultComponentRegistry
): ComponentRegistry {
  if (registry === defaultComponentRegistry && initialized) {
    return registry;
  }

  registry.register(trafficPlugin);

  if (registry === defaultComponentRegistry) {
    initialized = true;
  }

  return registry;
}
