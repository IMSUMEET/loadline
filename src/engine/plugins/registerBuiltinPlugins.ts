import { defaultComponentRegistry, type ComponentRegistry } from '../registry/ComponentRegistry';
import { trafficPlugin } from './trafficPlugin';
import { apiGatewayPlugin } from './apiGatewayPlugin';
import { loadBalancerPlugin } from './loadBalancerPlugin';
import { serverPlugin } from './serverPlugin';
import { cachePlugin } from './cachePlugin';
import { databasePlugin } from './databasePlugin';

let initialized = false;

export function registerBuiltinPlugins(
  registry: ComponentRegistry = defaultComponentRegistry
): ComponentRegistry {
  if (registry === defaultComponentRegistry && initialized) {
    return registry;
  }

  registry.register(trafficPlugin);
  registry.register(apiGatewayPlugin);
  registry.register(loadBalancerPlugin);
  registry.register(serverPlugin);
  registry.register(cachePlugin);
  registry.register(databasePlugin);

  if (registry === defaultComponentRegistry) {
    initialized = true;
  }

  return registry;
}
