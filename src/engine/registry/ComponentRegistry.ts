import type { ComponentCategory, ComponentType } from '../types';
import type { ComponentPlugin } from './ComponentPlugin';

export interface CategoryMeta {
  id: ComponentCategory;
  label: string;
  accent: string;
}

export const COMPONENT_CATEGORIES: CategoryMeta[] = [
  { id: 'traffic', label: 'Traffic & Users', accent: '#0284c7' },
];

/**
 * Extensible Registry for pluggable system components.
 * Each new component we design plugs in cleanly via register().
 */
export class ComponentRegistry {
  private readonly plugins = new Map<ComponentType, ComponentPlugin>();

  register(plugin: ComponentPlugin): this {
    this.plugins.set(plugin.meta.type, plugin);
    return this;
  }

  get(type: ComponentType): ComponentPlugin {
    const plugin = this.plugins.get(type);
    if (!plugin) {
      throw new Error(`Unknown component plugin type: "${type}"`);
    }
    return plugin;
  }

  has(type: ComponentType): boolean {
    return this.plugins.has(type);
  }

  getAll(): ComponentPlugin[] {
    return Array.from(this.plugins.values());
  }

  getByCategory(category: ComponentCategory): ComponentPlugin[] {
    return this.getAll().filter((p) => p.meta.category === category);
  }
}

export const defaultComponentRegistry = new ComponentRegistry();
