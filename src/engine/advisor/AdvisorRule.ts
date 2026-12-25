import type {
  AdvisorVerdict,
  DisplayUnit,
  EdgeFlow,
  NodeMetrics,
  ScenarioSettings,
  SystemEdge,
  SystemNode,
} from '../types';

export interface AdvisorContext {
  nodes: SystemNode[];
  edges: SystemEdge[];
  scenario: ScenarioSettings;
  nodeMetrics: Record<string, NodeMetrics>;
  edgeFlows: Record<string, EdgeFlow>;
  totalRps: number;
  displayUnit: DisplayUnit;
}

export interface AdvisorRule {
  readonly id: string;
  evaluate(ctx: AdvisorContext): AdvisorVerdict[];
}

export class AdvisorRegistry {
  private readonly rules = new Map<string, AdvisorRule>();

  register(rule: AdvisorRule): this {
    this.rules.set(rule.id, rule);
    return this;
  }

  evaluateAll(ctx: AdvisorContext): AdvisorVerdict[] {
    const verdicts: AdvisorVerdict[] = [];
    for (const rule of this.rules.values()) {
      verdicts.push(...rule.evaluate(ctx));
    }

    const order: Record<AdvisorVerdict['severity'], number> = {
      critical: 0,
      warning: 1,
      overkill: 2,
      good: 3,
    };

    return verdicts.sort((a, b) => order[a.severity] - order[b.severity]);
  }
}

export const defaultAdvisorRegistry = new AdvisorRegistry();
