import { defaultAdvisorRegistry, type AdvisorRegistry } from './AdvisorRule';

/**
 * Clean slate for pluggable architecture advisor rules.
 * We will register deeply accurate rules here as we design each real component together.
 */
export function registerBuiltinAdvisorRules(
  registry: AdvisorRegistry = defaultAdvisorRegistry
): AdvisorRegistry {
  return registry;
}
