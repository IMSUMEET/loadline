import { describe, expect, it } from 'vitest';
import {
  formatTrafficRate,
  runSimulation,
  STARTER_TEMPLATES,
  type ScenarioSettings,
  type SystemNode,
} from '../index';

const baseScenario: ScenarioSettings = {
  trafficMultiplier: 1,
  isSimulating: true,
};

describe('Loadline Fresh Foundation (Users Traffic)', () => {
  it('generates traffic cleanly in user-defined units (notifications/min, clicks/sec, orders/hour)', () => {
    const nodes: SystemNode[] = [
      {
        id: 'u1',
        type: 'traffic',
        label: 'Mobile Users',
        pattern: 'Web & Mobile',
        position: { x: 0, y: 0 },
        config: { volume: 60000, unitName: 'notifications', timeUnit: 'min', readPercent: 80 },
      },
    ];

    const res = runSimulation(nodes, [], baseScenario);
    expect(res.summary.displayUnit).toEqual({ unitName: 'notifications', timeUnit: 'min' });
    expect(formatTrafficRate(res.summary.totalRps, res.summary.displayUnit)).toBe('60k notifications/min');
    expect(res.nodeMetrics['u1'].readRps).toBeCloseTo(800, 1);
    expect(res.nodeMetrics['u1'].writeRps).toBeCloseTo(200, 1);
    expect(res.summary.validationState).toBe('pass');
  });

  it('starts cleanly with only Users on the fresh template', () => {
    const fresh = STARTER_TEMPLATES[0];
    expect(fresh.nodes).toHaveLength(1);
    expect(fresh.nodes[0].type).toBe('traffic');
    const res = runSimulation(fresh.nodes, fresh.edges, baseScenario);
    expect(res.summary.validationState).toBe('pass');
  });

  it('only flows traffic in the true source -> target direction and never fakes reverse flow', () => {
    const nodes: SystemNode[] = [
      {
        id: 'u1',
        type: 'traffic',
        label: 'Users',
        pattern: 'Web & Mobile',
        position: { x: 0, y: 0 },
        config: { volume: 60000, unitName: 'requests', timeUnit: 'min', readPercent: 50 },
      },
    ];

    const forward = runSimulation(
      nodes,
      [{ id: 'e-fwd', source: 'u1', target: 'shape-lb', kind: 'traffic' }],
      baseScenario
    );
    expect(forward.edgeFlows['e-fwd'].totalRps).toBeCloseTo(1000, 1);

    const reversed = runSimulation(
      nodes,
      [{ id: 'e-rev', source: 'shape-lb', target: 'u1', kind: 'traffic' }],
      baseScenario
    );
    expect(reversed.edgeFlows['e-rev'].totalRps).toBe(0);
    expect(reversed.edgeFlows['e-rev'].status).toBe('idle');
  });
});
