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

  it('loads the URL Shortener blueprint and propagates live traffic cleanly across every tier', () => {
    const urlShortener = STARTER_TEMPLATES.find((t) => t.id === 'url-shortener')!;
    expect(urlShortener).toBeDefined();
    expect(urlShortener.nodes).toHaveLength(1);
    expect(urlShortener.annotations.length).toBeGreaterThan(10);
    const res = runSimulation(urlShortener.nodes, urlShortener.edges, baseScenario);
    expect(res.summary.validationState).toBe('pass');
    expect(res.edgeFlows['e-users-gw'].totalRps).toBeGreaterThan(0);
    expect(res.edgeFlows['e-gw-read'].totalRps).toBeGreaterThan(0);
    expect(res.edgeFlows['e-read-redis'].totalRps).toBeGreaterThan(0);
    expect(res.edgeFlows['e-kafka-analytics'].totalRps).toBeGreaterThan(0);
    expect(res.edgeFlows['e-write-db'].totalRps).toBeGreaterThan(0);
    // Annotation note callouts must remain idle (0 traffic)
    expect(res.edgeFlows['e-note-cache'].totalRps).toBe(0);
  });

  it('starts cleanly with only Users on the Fresh Canvas template', () => {
    const fresh = STARTER_TEMPLATES.find((t) => t.id === 'fresh-users')!;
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
