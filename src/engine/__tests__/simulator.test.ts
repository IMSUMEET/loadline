import { describe, expect, it } from 'vitest';
import {
  estimateApiGatewayCapacityRps,
  estimateCacheCapacityRps,
  estimateDatabaseCapacityRps,
  estimateLoadBalancerCapacityRps,
  estimateServerCapacityRps,
  formatTrafficRate,
  getSystemAvailableRoutes,
  pruneStaleEdgeRoutes,
  runSimulation,
  serializeTrafficEndpoints,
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

  it('simulates the redesigned URL Shortener blueprint end-to-end with all 9 real 2.5D components (Users, API Gateway, Read LB, Read/Write Servers, Redis Cache-Aside, SQL Read Replica & Primary DB)', () => {
    const urlShortener = STARTER_TEMPLATES.find((t) => t.id === 'url-shortener')!;
    expect(urlShortener).toBeDefined();
    expect(urlShortener.nodes).toHaveLength(9);
    expect(urlShortener.annotations.length).toBeGreaterThan(8);

    const res = runSimulation(urlShortener.nodes, urlShortener.edges, baseScenario);
    expect(res.summary.validationState).toBe('pass');
    expect(res.summary.droppedRps).toBe(0);

    // 7.0M/min enters API Gateway -> 99% /{code} to Read LB -> 2 Read Services -> 100% check Redis (80% hit) + 20% cache misses to URL Read Replica; 1% /api/urls to Write Service -> URL Primary DB!
    expect(res.nodeMetrics['gw-1'].status).toBe('healthy');
    expect(res.nodeMetrics['lb-read'].status).toBe('healthy');
    expect(res.nodeMetrics['srv-read-1'].status).toBe('healthy');
    expect(res.nodeMetrics['srv-read-2'].status).toBe('healthy');
    expect(res.nodeMetrics['srv-write'].status).toBe('healthy');
    expect(res.nodeMetrics['cache-redis'].status).toBe('healthy');
    expect(res.nodeMetrics['db-read-replica'].status).toBe('healthy');
    expect(res.nodeMetrics['db-primary'].status).toBe('healthy');

    expect(res.edgeFlows['e-gw-lb'].totalRps * 60).toBeCloseTo(6930000, -2);
    expect(res.edgeFlows['e-gw-write'].totalRps * 60).toBeCloseTo(70000, -1);
    expect(res.edgeFlows['e-write-db'].totalRps * 60).toBeCloseTo(70000, -1);
    expect(res.nodeMetrics['cache-redis'].incomingRps * 60).toBeCloseTo(6930000, -2);
    // Read Replica receives ONLY 20% Read Misses (1.386M/min); Primary DB receives ONLY 100% Writes (70k/min)!
    expect(res.nodeMetrics['db-read-replica'].incomingRps * 60).toBeCloseTo(1386000, -2);
    expect(res.nodeMetrics['db-primary'].incomingRps * 60).toBeCloseTo(70000, -1);
    expect(res.edgeFlows['e-lb-r1'].totalRps).toBeCloseTo(res.edgeFlows['e-lb-r2'].totalRps, 1);

    // Pausing Redis triggers a REAL Thundering Herd: 100% of Reads (6.93M/min) slam Read Replica -> CRASHES, while Primary DB keeps writes healthy!
    const redisDownNodes = urlShortener.nodes.map((n) =>
      n.id === 'cache-redis' ? { ...n, isDown: true } : n
    );
    const stampede = runSimulation(redisDownNodes, urlShortener.edges, baseScenario);
    expect(stampede.nodeMetrics['db-read-replica'].incomingRps * 60).toBeCloseTo(6930000, -2);
    expect(stampede.nodeMetrics['db-read-replica'].status).toBe('failed');
    expect(stampede.nodeMetrics['db-primary'].status).toBe('healthy');

    // Whiteboard placeholder shapes & notes still NEVER process or emit traffic!
    expect(res.edgeFlows['e-note-cache'].totalRps).toBe(0);
    expect(res.edgeFlows['e-kafka-analytics'].totalRps).toBe(0);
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

  it('simulates real single-Server vertical scaling, custom developer vCPU/RAM specs, and max throughput override', () => {
    const makeNodes = (
      volumePerMin: number,
      serverPattern: string,
      serverConfig: Record<string, number | boolean | string>
    ): SystemNode[] => [
      {
        id: 'u1',
        type: 'traffic',
        label: 'Users',
        pattern: 'Web & Mobile',
        position: { x: 0, y: 0 },
        config: { volume: volumePerMin, unitName: 'requests', timeUnit: 'min', readPercent: 80 },
      },
      {
        id: 's1',
        type: 'server',
        label: 'API Server',
        pattern: serverPattern,
        position: { x: 300, y: 0 },
        config: serverConfig,
      },
    ];

    const edges = [
      { id: 'e1', source: 'u1', target: 's1', kind: 'traffic' as const },
      { id: 'e2', source: 's1', target: 'downstream', kind: 'traffic' as const },
    ];

    // 1. Healthy single Small App Server at 120k req/min (2k rps < 4k rps cap)
    const healthy = runSimulation(
      makeNodes(120000, 'App Server', { machineSize: 'small' }),
      edges,
      baseScenario
    );
    expect(healthy.nodeMetrics['s1'].status).toBe('healthy');
    expect(healthy.nodeMetrics['s1'].droppedRps).toBe(0);
    expect(healthy.edgeFlows['e2'].totalRps).toBeCloseTo(2000, 1);

    // 2. Overloaded single Small App Server at 600k req/min (10k rps > 4k cap) -> CRASHES & chokes incoming edge!
    const crashed = runSimulation(
      makeNodes(600000, 'App Server', { machineSize: 'small' }),
      edges,
      baseScenario
    );
    expect(crashed.nodeMetrics['s1'].status).toBe('failed');
    expect(crashed.nodeMetrics['s1'].droppedRps).toBeGreaterThan(8000);
    expect(crashed.edgeFlows['e1'].status).toBe('failed');
    expect(crashed.summary.validationState).toBe('fail');

    // 3. Vertically scaling single server to Medium (8 vCPU) handles 600k/min cleanly!
    const vertScaled = runSimulation(
      makeNodes(600000, 'App Server', { machineSize: 'medium' }),
      edges,
      baseScenario
    );
    expect(vertScaled.nodeMetrics['s1'].status).toBe('healthy');
    expect(vertScaled.nodeMetrics['s1'].droppedRps).toBe(0);

    // 4. Developer Custom Specs (32 vCPU / 64 GB RAM) handles 1.8M/min cleanly!
    const customHw = runSimulation(
      makeNodes(1800000, 'App Server', {
        customSpecsEnabled: true,
        customCpu: 32,
        customRamGb: 64,
        customMaxRps: 0,
      }),
      edges,
      baseScenario
    );
    expect(customHw.nodeMetrics['s1'].status).toBe('healthy');

    // 5. Developer exact benchmark max throughput override (e.g. 10,000 req/sec -> 50% util at 300k/min!)
    const customOverride = runSimulation(
      makeNodes(300000, 'App Server', {
        customSpecsEnabled: true,
        customCpu: 4,
        customRamGb: 8,
        customMaxRps: 10000,
      }),
      edges,
      baseScenario
    );
    expect(customOverride.nodeMetrics['s1'].status).toBe('healthy');
    expect(customOverride.nodeMetrics['s1'].utilizationPct).toBeCloseTo(50, 1);

    // 6. Switching single Small server to Web Server (Nginx) handles 1.2M/min easily!
    const webSrv = runSimulation(
      makeNodes(1200000, 'Web Server', { machineSize: 'small' }),
      edges,
      baseScenario
    );
    expect(webSrv.nodeMetrics['s1'].status).toBe('healthy');
  });

  it('simulates all 5 Load Balancer algorithms distinctly and defaults Automatic Failover to OFF until enabled', () => {
    const baseNodes: SystemNode[] = [
      {
        id: 'u1',
        type: 'traffic',
        label: 'Users',
        pattern: 'Web & Mobile',
        position: { x: 0, y: 0 },
        config: { volume: 600000, unitName: 'requests', timeUnit: 'min', readPercent: 100 }, // 10,000 R/s
      },
      {
        id: 'lb1',
        type: 'load_balancer',
        label: 'API LB',
        pattern: 'L7 Application LB',
        position: { x: 250, y: 0 },
        config: { algorithm: 'round_robin', healthChecks: false },
      },
      {
        id: 's1',
        type: 'server',
        label: 'Small Server',
        pattern: 'App Server',
        position: { x: 500, y: -100 },
        config: { machineSize: 'small' }, // 4,000 rps cap, 10ms base latency
      },
      {
        id: 's2',
        type: 'server',
        label: 'Large Server',
        pattern: 'App Server',
        position: { x: 500, y: 100 },
        config: { machineSize: 'large' }, // 28,800 rps cap, 10ms base latency
      },
    ];

    const edges = [
      { id: 'e-u-lb', source: 'u1', target: 'lb1', kind: 'traffic' as const },
      { id: 'e-s1', source: 'lb1', target: 's1', kind: 'traffic' as const, trafficWeight: 1 },
      { id: 'e-s2', source: 'lb1', target: 's2', kind: 'traffic' as const, trafficWeight: 3 },
    ];

    // 1. Round Robin: strict 50/50 (5,000 vs 5,000) — Small crashes (>110%), ignoring weights & server size!
    const rr = runSimulation(baseNodes, edges, baseScenario);
    expect(rr.edgeFlows['e-s1'].totalRps).toBeCloseTo(5000, 1);
    expect(rr.edgeFlows['e-s2'].totalRps).toBeCloseTo(5000, 1);
    expect(rr.nodeMetrics['s1'].status).toBe('failed');
    expect(rr.nodeMetrics['s2'].status).toBe('healthy');

    // 2. Weighted Round Robin: follows 1x vs 3x edge weights (2,500 vs 7,500) — both healthy!
    const wrr = runSimulation(
      baseNodes.map((n) => (n.id === 'lb1' ? { ...n, config: { ...n.config, algorithm: 'weighted_round_robin' } } : n)),
      edges,
      baseScenario
    );
    expect(wrr.edgeFlows['e-s1'].totalRps).toBeCloseTo(2500, 1);
    expect(wrr.edgeFlows['e-s2'].totalRps).toBeCloseTo(7500, 1);
    expect(wrr.nodeMetrics['s1'].status).toBe('healthy');

    // 3. Least Connections: backs off Small before saturation (Small ~3.1k, Large ~6.9k) — Small SURVIVES!
    const lc = runSimulation(
      baseNodes.map((n) => (n.id === 'lb1' ? { ...n, config: { ...n.config, algorithm: 'least_connections' } } : n)),
      edges,
      baseScenario
    );
    expect(lc.edgeFlows['e-s1'].totalRps).toBeLessThan(3800);
    expect(lc.edgeFlows['e-s2'].totalRps).toBeGreaterThan(6200);
    expect(lc.nodeMetrics['s1'].status).not.toBe('failed');

    // 4. Least Response Time: equalizes live response time -> splits proportional to capacity (~12.2% vs ~87.8%)!
    const lrt = runSimulation(
      baseNodes.map((n) => (n.id === 'lb1' ? { ...n, config: { ...n.config, algorithm: 'least_response_time' } } : n)),
      edges,
      baseScenario
    );
    expect(lrt.edgeFlows['e-s1'].totalRps).toBeLessThan(lc.edgeFlows['e-s1'].totalRps);
    expect(lrt.edgeFlows['e-s2'].totalRps).toBeGreaterThan(8000);
    expect(lrt.nodeMetrics['s1'].utilizationPct).toBeCloseTo(lrt.nodeMetrics['s2'].utilizationPct, 1);

    // 5. IP Hash (Sticky): deterministic sticky hot-spot skew (~59.4% vs ~40.6% for 2 targets)
    const iph = runSimulation(
      baseNodes.map((n) => (n.id === 'lb1' ? { ...n, config: { ...n.config, algorithm: 'ip_hash' } } : n)),
      edges,
      baseScenario
    );
    expect(iph.edgeFlows['e-s1'].totalRps).toBeGreaterThan(5500);
    expect(iph.edgeFlows['e-s2'].totalRps).toBeLessThan(4500);

    // 6. Failover OFF by default: pausing s1 drops its 50% share visibly; Large still only gets 50%!
    const noFailover = runSimulation(
      baseNodes.map((n) => (n.id === 's1' ? { ...n, isDown: true } : n)),
      edges,
      baseScenario
    );
    expect(noFailover.edgeFlows['e-s1'].totalRps).toBeCloseTo(5000, 1);
    expect(noFailover.edgeFlows['e-s1'].status).toBe('failed');
    expect(noFailover.edgeFlows['e-s2'].totalRps).toBeCloseTo(5000, 1);
    expect(noFailover.summary.droppedRps).toBeCloseTo(5000, 1);

    // 7. Failover ON (Developer Options): pausing s1 reroutes 100% (10,000/s) cleanly to s2 with 0 drops!
    const withFailover = runSimulation(
      baseNodes.map((n) =>
        n.id === 's1'
          ? { ...n, isDown: true }
          : n.id === 'lb1'
            ? { ...n, config: { ...n.config, healthChecks: true } }
            : n
      ),
      edges,
      baseScenario
    );
    expect(withFailover.edgeFlows['e-s1'].totalRps).toBe(0);
    expect(withFailover.edgeFlows['e-s2'].totalRps).toBeCloseTo(10000, 1);
    expect(withFailover.summary.droppedRps).toBe(0);
  });

  it('routes Reads Only vs Writes Only cleanly across dedicated server pools', () => {
    const nodes: SystemNode[] = [
      {
        id: 'u1',
        type: 'traffic',
        label: 'Users',
        pattern: 'Web & Mobile',
        position: { x: 0, y: 0 },
        config: { volume: 60000, unitName: 'requests', timeUnit: 'min', readPercent: 80 }, // 800 R/s + 200 W/s
      },
      {
        id: 'lb1',
        type: 'load_balancer',
        label: 'API LB',
        pattern: 'L7 Application LB',
        position: { x: 250, y: 0 },
        config: { algorithm: 'round_robin', healthChecks: false },
      },
      {
        id: 'read1',
        type: 'server',
        label: 'Read Server',
        pattern: 'App Server',
        position: { x: 500, y: -100 },
        config: { machineSize: 'small' },
      },
      {
        id: 'write1',
        type: 'server',
        label: 'Write Server',
        pattern: 'App Server',
        position: { x: 500, y: 100 },
        config: { machineSize: 'small' },
      },
    ];

    const edges = [
      { id: 'e-u-lb', source: 'u1', target: 'lb1', kind: 'traffic' as const },
      { id: 'e-r1', source: 'lb1', target: 'read1', kind: 'traffic' as const, trafficFilter: 'read' as const },
      { id: 'e-w1', source: 'lb1', target: 'write1', kind: 'traffic' as const, trafficFilter: 'write' as const },
    ];

    const res = runSimulation(nodes, edges, baseScenario);
    expect(res.edgeFlows['e-r1'].readRps).toBeCloseTo(800, 1);
    expect(res.edgeFlows['e-r1'].writeRps).toBe(0);
    expect(res.edgeFlows['e-w1'].writeRps).toBeCloseTo(200, 1);
    expect(res.edgeFlows['e-w1'].readRps).toBe(0);
  });

  it('guarantees displayed server capacity ALWAYS matches exact 100.0% simulation utilization for any Read/Write mix', () => {
    for (const readPct of [100, 80, 50, 0]) {
      const config = { machineSize: 'xlarge' };
      const pattern = 'App Server';
      const displayedCapRps = estimateServerCapacityRps(config, pattern, readPct / 100);
      const exactVolumePerMin = displayedCapRps * 60;

      const res = runSimulation(
        [
          {
            id: 'u1',
            type: 'traffic',
            label: 'Users',
            pattern: 'Web & Mobile',
            position: { x: 0, y: 0 },
            config: { volume: exactVolumePerMin, unitName: 'requests', timeUnit: 'min', readPercent: readPct },
          },
          {
            id: 's1',
            type: 'server',
            label: 'Server',
            pattern,
            position: { x: 300, y: 0 },
            config,
          },
        ],
        [{ id: 'e1', source: 'u1', target: 's1', kind: 'traffic' }],
        baseScenario
      );

      expect(res.nodeMetrics['s1'].utilizationPct).toBeCloseTo(100, 2);
      expect(res.nodeMetrics['s1'].droppedRps).toBe(0);
    }
  });

  it('always propagates traffic from Users to Load Balancer and Server even if nodes appear in any order or a reverse edge exists', () => {
    const nodes: SystemNode[] = [
      {
        id: 's1',
        type: 'server',
        label: 'Service',
        pattern: 'App Server',
        position: { x: 500, y: 0 },
        config: { machineSize: 'medium' },
      },
      {
        id: 'lb1',
        type: 'load_balancer',
        label: 'Load Balancer',
        pattern: 'L7 Application LB',
        position: { x: 250, y: 0 },
        config: { algorithm: 'round_robin', healthChecks: false },
      },
      {
        id: 'u1',
        type: 'traffic',
        label: 'Users',
        pattern: 'Web & Mobile',
        position: { x: 0, y: 0 },
        config: { volume: 120000, unitName: 'requests', timeUnit: 'min', readPercent: 80 },
      },
    ];

    const edges = [
      { id: 'e-u-lb', source: 'u1', target: 'lb1', kind: 'traffic' as const },
      { id: 'e-lb-s1', source: 'lb1', target: 's1', kind: 'traffic' as const },
      { id: 'e-return', source: 'lb1', target: 'u1', kind: 'traffic' as const },
    ];

    const res = runSimulation(nodes, edges, baseScenario);
    expect(res.nodeMetrics['lb1'].incomingRps).toBeCloseTo(2000, 1);
    expect(res.nodeMetrics['s1'].incomingRps).toBeCloseTo(1000, 1);
  });

  it('strictly conserves traffic: flags unrouted Writes as dropped when all outgoing LB arrows are Reads Only', () => {
    const nodes: SystemNode[] = [
      {
        id: 'u1',
        type: 'traffic',
        label: 'Users',
        pattern: 'Web & Mobile',
        position: { x: 0, y: 0 },
        config: { volume: 2000000, unitName: 'requests', timeUnit: 'min', readPercent: 80 }, // 1.6M/m R + 400k/m W
      },
      {
        id: 'lb1',
        type: 'load_balancer',
        label: 'Load Balancer',
        pattern: 'L7 Application LB',
        position: { x: 250, y: 0 },
        config: { algorithm: 'least_response_time', healthChecks: false },
      },
      {
        id: 'r1',
        type: 'server',
        label: 'Read Service',
        pattern: 'App Server',
        position: { x: 500, y: -80 },
        config: { machineSize: 'medium' },
      },
      {
        id: 'r2',
        type: 'server',
        label: 'Read Service 2',
        pattern: 'App Server',
        position: { x: 500, y: 80 },
        config: { machineSize: 'medium' },
      },
    ];

    const edges = [
      { id: 'e-u-lb', source: 'u1', target: 'lb1', kind: 'traffic' as const },
      { id: 'e-r1', source: 'lb1', target: 'r1', kind: 'traffic' as const, trafficFilter: 'read' as const },
      { id: 'e-r2', source: 'lb1', target: 'r2', kind: 'traffic' as const, trafficFilter: 'read' as const },
    ];

    const res = runSimulation(nodes, edges, baseScenario);
    const totalIn = res.nodeMetrics['lb1'].incomingRps;
    const forwarded = res.edgeFlows['e-r1'].totalRps + res.edgeFlows['e-r2'].totalRps;
    const dropped = res.nodeMetrics['lb1'].droppedRps;

    // 100% Conservation: forwarded (1.6M/m) + dropped (400k/m) === incoming (2.0M/m)!
    expect(forwarded + dropped).toBeCloseTo(totalIn, 1);
    expect(dropped * 60).toBeCloseTo(400000, 0);
    expect(res.nodeMetrics['lb1'].status).toBe('critical');
    expect(res.nodeMetrics['lb1'].failureReason).toContain('Writes');
    expect(res.summary.validationState).toBe('fail');
  });

  it('calculates exact Load Balancer bandwidth capacity (10 Gbps / 14 KB = 89,286 req/s) and crashes cleanly when saturated', () => {
    // Exact bandwidth-limited formula check: 10 Gbps / 14 KB = 89,285.71 req/s (~89,286 req/s)
    const cap10g14kb = estimateLoadBalancerCapacityRps({ bandwidthGbps: 10, payloadKb: 14 });
    expect(Math.round(cap10g14kb)).toBe(89286);

    // 100.0% utilization invariant at exact capacity (1 Gbps / 14 KB = 8,928.57 req/s)
    const cap1g14kb = estimateLoadBalancerCapacityRps({ bandwidthGbps: 1, payloadKb: 14 });
    const atExactLimit = runSimulation(
      [
        {
          id: 'u1',
          type: 'traffic',
          label: 'Users',
          pattern: 'Web & Mobile',
          position: { x: 0, y: 0 },
          config: { volume: cap1g14kb * 60, unitName: 'requests', timeUnit: 'min', readPercent: 100 },
        },
        {
          id: 'lb1',
          type: 'load_balancer',
          label: 'Edge LB',
          pattern: 'L7 Application LB',
          position: { x: 250, y: 0 },
          config: { algorithm: 'round_robin', bandwidthGbps: 1, payloadKb: 14, healthChecks: false },
        },
        {
          id: 's1',
          type: 'server',
          label: 'Server',
          pattern: 'Web Server',
          position: { x: 500, y: 0 },
          config: { machineSize: 'large' },
        },
      ],
      [
        { id: 'e1', source: 'u1', target: 'lb1', kind: 'traffic' },
        { id: 'e2', source: 'lb1', target: 's1', kind: 'traffic' },
      ],
      baseScenario
    );
    expect(atExactLimit.nodeMetrics['lb1'].utilizationPct).toBeCloseTo(100, 2);
    expect(atExactLimit.nodeMetrics['lb1'].droppedRps).toBe(0);

    // Increasing payload to 50 KB on 1 Gbps (2,500 req/s max) at 8,929 req/s CRASHES the LB and starves downstream server!
    const crashedLb = runSimulation(
      [
        {
          id: 'u1',
          type: 'traffic',
          label: 'Users',
          pattern: 'Web & Mobile',
          position: { x: 0, y: 0 },
          config: { volume: cap1g14kb * 60, unitName: 'requests', timeUnit: 'min', readPercent: 100 },
        },
        {
          id: 'lb1',
          type: 'load_balancer',
          label: 'Edge LB',
          pattern: 'L7 Application LB',
          position: { x: 250, y: 0 },
          config: { algorithm: 'round_robin', bandwidthGbps: 1, payloadKb: 50, healthChecks: false },
        },
        {
          id: 's1',
          type: 'server',
          label: 'Server',
          pattern: 'Web Server',
          position: { x: 500, y: 0 },
          config: { machineSize: 'large' },
        },
      ],
      [
        { id: 'e1', source: 'u1', target: 'lb1', kind: 'traffic' },
        { id: 'e2', source: 'lb1', target: 's1', kind: 'traffic' },
      ],
      baseScenario
    );
    expect(crashedLb.nodeMetrics['lb1'].status).toBe('failed');
    expect(crashedLb.edgeFlows['e2'].totalRps).toBe(0);

    // Developer Custom Max Capacity Override (e.g. 20,000 req/s -> exact 50% at 600k/min!)
    const customLb = runSimulation(
      [
        {
          id: 'u1',
          type: 'traffic',
          label: 'Users',
          pattern: 'Web & Mobile',
          position: { x: 0, y: 0 },
          config: { volume: 600000, unitName: 'requests', timeUnit: 'min', readPercent: 100 },
        },
        {
          id: 'lb1',
          type: 'load_balancer',
          label: 'Edge LB',
          pattern: 'L7 Application LB',
          position: { x: 250, y: 0 },
          config: {
            algorithm: 'round_robin',
            customSpecsEnabled: true,
            customBandwidthGbps: 25,
            customPayloadKb: 14,
            customMaxRps: 20000,
          },
        },
      ],
      [{ id: 'e1', source: 'u1', target: 'lb1', kind: 'traffic' }],
      baseScenario
    );
    expect(customLb.nodeMetrics['lb1'].utilizationPct).toBeCloseTo(50, 2);
  });

  it('routes granular Users URL endpoints (/read, /write, /monitoring) through API Gateway with exact precedence, 404 detection, and 429 rate limiting', () => {
    const endpointsJson = serializeTrafficEndpoints([
      { id: '1', method: 'GET', path: '/read', sharePct: 70 },
      { id: '2', method: 'POST', path: '/write', sharePct: 20 },
      { id: '3', method: 'GET', path: '/monitoring', sharePct: 10 },
    ]);

    const nodes: SystemNode[] = [
      {
        id: 'u1',
        type: 'traffic',
        label: 'Users',
        pattern: 'Web & Mobile',
        position: { x: 0, y: 0 },
        config: {
          volume: 600000, // 10,000 req/s total -> 7k /read, 2k /write, 1k /monitoring
          unitName: 'requests',
          timeUnit: 'min',
          readPercent: 80,
          endpointsJson,
        },
      },
      {
        id: 'gw1',
        type: 'api_gateway',
        label: 'API Gateway',
        pattern: 'URL Router',
        position: { x: 250, y: 0 },
        config: { gatewayTier: 'standard' },
      },
      {
        id: 's-read',
        type: 'server',
        label: 'Read Service',
        pattern: 'App Server',
        position: { x: 520, y: -120 },
        config: { machineSize: 'medium' },
      },
      {
        id: 's-write',
        type: 'server',
        label: 'Write Service',
        pattern: 'App Server',
        position: { x: 520, y: 0 },
        config: { machineSize: 'medium' },
      },
      {
        id: 's-mon',
        type: 'server',
        label: 'Monitoring Service',
        pattern: 'App Server',
        position: { x: 520, y: 120 },
        config: { machineSize: 'small' },
      },
    ];

    const edges = [
      { id: 'e-u-gw', source: 'u1', target: 'gw1', kind: 'traffic' as const },
      { id: 'e-read', source: 'gw1', target: 's-read', kind: 'traffic' as const, trafficFilter: 'read' as const },
      { id: 'e-write', source: 'gw1', target: 's-write', kind: 'traffic' as const, routePath: '/write' },
      { id: 'e-mon', source: 'gw1', target: 's-mon', kind: 'traffic' as const, routePath: '/monitoring' },
    ];

    // 1. Exact URL route (/monitoring) wins over Read fallback -> 7k to Read, 2k to Write, 1k to Monitoring!
    const routed = runSimulation(nodes, edges, baseScenario);
    expect(routed.nodeMetrics['gw1'].incomingRps).toBeCloseTo(10000, 1);
    expect(routed.edgeFlows['e-read'].totalRps).toBeCloseTo(7000, 1);
    expect(routed.edgeFlows['e-write'].totalRps).toBeCloseTo(2000, 1);
    expect(routed.edgeFlows['e-mon'].totalRps).toBeCloseTo(1000, 1);
    expect(routed.nodeMetrics['gw1'].droppedRps).toBe(0);

    // 2. Removing the /monitoring route -> explicit 404 drop of 1,000/s (when read edge is explicitly /read)
    const missingRoute = runSimulation(
      nodes,
      [
        { id: 'e-u-gw', source: 'u1', target: 'gw1', kind: 'traffic' as const },
        { id: 'e-read', source: 'gw1', target: 's-read', kind: 'traffic' as const, routePath: '/read' },
        { id: 'e-write', source: 'gw1', target: 's-write', kind: 'traffic' as const, routePath: '/write' },
      ],
      baseScenario
    );
    expect(missingRoute.nodeMetrics['gw1'].droppedRps).toBeCloseTo(1000, 1);
    expect(missingRoute.nodeMetrics['gw1'].failureReason).toContain('/monitoring');
    expect(missingRoute.nodeMetrics['gw1'].unroutedRoutes).toHaveLength(1);
    expect(missingRoute.summary.validationState).toBe('fail');
    expect(
      missingRoute.verdicts.some(
        (v) => v.affectedNodeId === 'gw1' && v.title.includes('/monitoring')
      )
    ).toBe(true);

    // 3. Developer Rate Limiting (HTTP 429) caps 10k/s down to 5k/s cleanly!
    const rateLimited = runSimulation(
      nodes.map((n) =>
        n.id === 'gw1'
          ? { ...n, config: { ...n.config, rateLimitEnabled: true, rateLimitRps: 5000 } }
          : n
      ),
      edges,
      baseScenario
    );
    expect(rateLimited.nodeMetrics['gw1'].shedRps).toBeCloseTo(5000, 1);
    expect(rateLimited.edgeFlows['e-read'].totalRps).toBeCloseTo(3500, 1);
    expect(rateLimited.edgeFlows['e-write'].totalRps).toBeCloseTo(1000, 1);
    expect(rateLimited.edgeFlows['e-mon'].totalRps).toBeCloseTo(500, 1);

    // 4. 100.0% capacity math invariant for API Gateway (Standard + Auth overhead)
    const gwCap = estimateApiGatewayCapacityRps({ gatewayTier: 'standard', authEnabled: true });
    const atLimit = runSimulation(
      [
        {
          id: 'u1',
          type: 'traffic',
          label: 'Users',
          pattern: 'Web & Mobile',
          position: { x: 0, y: 0 },
          config: { volume: gwCap * 60, unitName: 'requests', timeUnit: 'min', readPercent: 100 },
        },
        {
          id: 'gw1',
          type: 'api_gateway',
          label: 'API Gateway',
          pattern: 'URL Router',
          position: { x: 250, y: 0 },
          config: { gatewayTier: 'standard', authEnabled: true },
        },
      ],
      [{ id: 'e1', source: 'u1', target: 'gw1', kind: 'traffic' }],
      baseScenario
    );
    expect(atLimit.nodeMetrics['gw1'].utilizationPct).toBeCloseTo(100, 2);
    expect(atLimit.nodeMetrics['gw1'].droppedRps).toBe(0);
  });

  it('dynamically syncs system URLs onto traffic arrows, prunes removed URLs, and routes URLs on Load Balancer arrows too', () => {
    const withMonNodes: SystemNode[] = [
      {
        id: 'u1',
        type: 'traffic',
        label: 'Users',
        pattern: 'Web & Mobile',
        position: { x: 0, y: 0 },
        config: {
          volume: 600000, // 10k/s
          unitName: 'requests',
          timeUnit: 'min',
          endpointsJson: serializeTrafficEndpoints([
            { id: '1', method: 'GET', path: '/read', sharePct: 70 },
            { id: '2', method: 'POST', path: '/write', sharePct: 20 },
            { id: '3', method: 'GET', path: '/monitoring', sharePct: 10 },
          ]),
        },
      },
      {
        id: 'lb1',
        type: 'load_balancer',
        label: 'LB',
        pattern: 'L7 Application LB',
        position: { x: 250, y: 0 },
        config: { algorithm: 'round_robin', healthChecks: false },
      },
      {
        id: 's1',
        type: 'server',
        label: 'App',
        pattern: 'App Server',
        position: { x: 500, y: -60 },
        config: { machineSize: 'large' },
      },
      {
        id: 's2',
        type: 'server',
        label: 'Monitor',
        pattern: 'App Server',
        position: { x: 500, y: 60 },
        config: { machineSize: 'small' },
      },
    ];

    // 1. Dynamic system route discovery includes /monitoring
    const routes = getSystemAvailableRoutes(withMonNodes).map((r) => r.path);
    expect(routes).toEqual(['/read', '/write', '/monitoring']);

    // 2. Load Balancer outgoing arrow with routePath '/monitoring' isolates /monitoring cleanly while catch-all takes /read + /write!
    const edges = [
      { id: 'e-u-lb', source: 'u1', target: 'lb1', kind: 'traffic' as const },
      { id: 'e-app', source: 'lb1', target: 's1', kind: 'traffic' as const },
      { id: 'e-mon', source: 'lb1', target: 's2', kind: 'traffic' as const, routePath: '/monitoring' },
      { id: 'e-wild', source: 'lb1', target: 's1', kind: 'normal' as const, routePath: '/api/*' },
    ];
    const sim = runSimulation(withMonNodes, edges, baseScenario);
    expect(sim.edgeFlows['e-mon'].totalRps).toBeCloseTo(1000, 1);
    expect(sim.edgeFlows['e-app'].totalRps).toBeCloseTo(9000, 1);

    // 3. Removing /monitoring from Users automatically prunes /monitoring from arrows (while preserving wildcards like /api/*)
    //    AND when prevNodes is supplied, preserves Read vs Write intent instead of turning into 50/50 All!
    const withoutMonNodes = withMonNodes.map((n) =>
      n.id === 'u1' ? { ...n, config: { ...n.config, endpointsJson: '', readPercent: 80 } } : n
    );
    expect(getSystemAvailableRoutes(withoutMonNodes).map((r) => r.path)).toEqual(['/read', '/write']);
    const pruned = pruneStaleEdgeRoutes(withoutMonNodes, edges, withMonNodes);
    expect(pruned.find((e) => e.id === 'e-mon')?.routePath).toBe('');
    expect(pruned.find((e) => e.id === 'e-mon')?.trafficFilter).toBe('read');
    expect(pruned.find((e) => e.id === 'e-wild')?.routePath).toBe('/api/*');

    // 4. Toggling Custom URLs OFF on URL Shortener preserves 99% Read (6.93M/m) & 1% Write (70k/m) — NEVER 3.5M / 3.5M!
    const urlShortener = STARTER_TEMPLATES.find((t) => t.id === 'url-shortener')!;
    const stdNodes = urlShortener.nodes.map((n) =>
      n.id === 'users-1' ? { ...n, config: { ...n.config, endpointsJson: '', readPercent: 99 } } : n
    );
    const stdEdges = pruneStaleEdgeRoutes(stdNodes, urlShortener.edges, urlShortener.nodes);
    const stdSim = runSimulation(stdNodes, stdEdges, baseScenario);
    expect(stdSim.edgeFlows['e-gw-lb'].totalRps * 60).toBeCloseTo(6930000, -2);
    expect(stdSim.edgeFlows['e-gw-write'].totalRps * 60).toBeCloseTo(70000, -1);
  });

  it('models true B-Tree vs LSM-Tree trade-off (SQL wins Read-Heavy, NoSQL LSM wins Write-Heavy), Read Replica write-rejection, disk limits, and exact 100.0% capacity math', () => {
    const dbEdges = [{ id: 'e1', source: 'u1', target: 'db1', kind: 'traffic' as const }];

    // 1A. READ-HEAVY workload (12,000 reads/sec on Small 4 vCPU DB):
    //     - Relational SQL (B-Tree): 16,800 R/s max -> HEALTHY (~71.4% load, lower read latency!)
    //     - NoSQL (LSM-Tree): 9,600 R/s max -> CRASHES (Read Amplification across SSTables!)
    const readTraffic: SystemNode = {
      id: 'u1',
      type: 'traffic',
      label: 'Readers',
      pattern: 'API',
      position: { x: 0, y: 0 },
      config: { volume: 12000, unitName: 'reads', timeUnit: 'sec', readPercent: 100 },
    };
    const sqlReadSim = runSimulation(
      [
        readTraffic,
        {
          id: 'db1',
          type: 'database',
          label: 'Postgres',
          pattern: 'Primary DB',
          position: { x: 300, y: 0 },
          config: { dbEngine: 'relational', machineSize: 'small' },
        },
      ],
      dbEdges,
      baseScenario
    );
    const nosqlReadSim = runSimulation(
      [
        readTraffic,
        {
          id: 'db1',
          type: 'database',
          label: 'Cassandra',
          pattern: 'Primary DB',
          position: { x: 300, y: 0 },
          config: { dbEngine: 'nosql', machineSize: 'small' },
        },
      ],
      dbEdges,
      baseScenario
    );
    expect(sqlReadSim.nodeMetrics['db1'].status).toBe('healthy');
    expect(sqlReadSim.nodeMetrics['db1'].utilizationPct).toBeLessThan(
      nosqlReadSim.nodeMetrics['db1'].utilizationPct
    );
    expect(nosqlReadSim.nodeMetrics['db1'].status).toBe('failed');

    // 1B. WRITE-HEAVY workload (10,000 writes/sec on Small 4 vCPU DB):
    //     - Relational SQL (B-Tree): 4,000 W/s max -> CRASHES (WAL + B-Tree page locks)!
    //     - NoSQL (LSM-Tree): 19,200 W/s max -> HEALTHY (~52.1%, append-only CommitLog + Memtable)!
    const writeTraffic: SystemNode = {
      id: 'u1',
      type: 'traffic',
      label: 'Telemetry Writers',
      pattern: 'API',
      position: { x: 0, y: 0 },
      config: { volume: 10000, unitName: 'writes', timeUnit: 'sec', readPercent: 0 },
    };

    const sqlSim = runSimulation(
      [
        writeTraffic,
        {
          id: 'db1',
          type: 'database',
          label: 'Primary DB',
          pattern: 'Primary DB',
          position: { x: 300, y: 0 },
          config: { dbEngine: 'relational', machineSize: 'small' },
        },
      ],
      dbEdges,
      baseScenario
    );
    expect(sqlSim.nodeMetrics['db1'].status).toBe('failed');
    expect(sqlSim.nodeMetrics['db1'].failureReason).toMatch(/NoSQL|Write bottleneck/i);

    const nosqlSim = runSimulation(
      [
        writeTraffic,
        {
          id: 'db1',
          type: 'database',
          label: 'URL Mapping DB',
          pattern: 'Primary DB',
          position: { x: 300, y: 0 },
          config: { dbEngine: 'nosql', machineSize: 'small' },
        },
      ],
      dbEdges,
      baseScenario
    );
    expect(nosqlSim.nodeMetrics['db1'].status).toBe('healthy');
    expect(nosqlSim.nodeMetrics['db1'].utilizationPct).toBeCloseTo((10000 / 19200) * 100, 1);

    // 2. A separate canvas Database node with Role = "Read Replica" cleanly rejects direct client writes!
    const replicaWriteSim = runSimulation(
      [
        writeTraffic,
        {
          id: 'db1',
          type: 'database',
          label: 'Read Replica 1',
          pattern: 'Read Replica',
          position: { x: 300, y: 0 },
          config: { dbEngine: 'relational', machineSize: 'large' },
        },
      ],
      dbEdges,
      baseScenario
    );
    expect(replicaWriteSim.nodeMetrics['db1'].status).toBe('critical');
    expect(replicaWriteSim.nodeMetrics['db1'].droppedRps).toBeCloseTo(10000, 1);
    expect(replicaWriteSim.nodeMetrics['db1'].failureReason).toMatch(/Read Replica rejected/i);

    // 3. Exact 100.0% utilization invariant across both engines, sizes, and Read/Write mixes!
    const configs = [
      { dbEngine: 'relational', machineSize: 'large' },
      { dbEngine: 'relational', machineSize: 'metal' },
      { dbEngine: 'nosql', machineSize: 'medium' },
      { dbEngine: 'nosql', machineSize: 'xlarge' },
    ];
    for (const cfg of configs) {
      for (const readPct of [100, 80, 50, 0]) {
        const capRps = estimateDatabaseCapacityRps(cfg, readPct / 100);
        const res = runSimulation(
          [
            {
              id: 'u1',
              type: 'traffic',
              label: 'Users',
              position: { x: 0, y: 0 },
              config: { volume: capRps * 60, unitName: 'requests', timeUnit: 'min', readPercent: readPct },
            },
            {
              id: 'db1',
              type: 'database',
              label: 'DB',
              pattern: 'Primary DB',
              position: { x: 300, y: 0 },
              config: cfg,
            },
          ],
          dbEdges,
          baseScenario
        );
        expect(res.nodeMetrics['db1'].utilizationPct).toBeCloseTo(100, 2);
        expect(res.nodeMetrics['db1'].droppedRps).toBe(0);
      }
    }

    // 4. Developer Disk Capacity Check: 500M rows × 5 KB = 2.5 TB exceeds 2 TB single-node disk -> flags sharding!
    const storageFull = runSimulation(
      [
        {
          id: 'u1',
          type: 'traffic',
          label: 'Users',
          position: { x: 0, y: 0 },
          config: { volume: 100, unitName: 'requests', timeUnit: 'sec', readPercent: 80 },
        },
        {
          id: 'db1',
          type: 'database',
          label: 'User DB',
          pattern: 'Primary DB',
          position: { x: 300, y: 0 },
          config: {
            dbEngine: 'relational',
            machineSize: 'small',
            storageTrackingEnabled: true,
            datasetMillions: 500,
            recordSizeKb: 5,
            maxDiskGb: 2048,
          },
        },
      ],
      dbEdges,
      baseScenario
    );
    expect(storageFull.nodeMetrics['db1'].status).toBe('failed');
    expect(storageFull.nodeMetrics['db1'].failureReason).toMatch(/2\.5 TB|2 database shards/i);
  });

  it('models all 4 Redis strategies (Cache-Aside, Read-Through, Write-Through, Write-Behind), hybrid App+Redis+DB wiring with zero double-counting, memory eviction decay, and exact 100.0% capacity math', () => {
    // 1. Read-Through (inline: Server -> Redis -> DB): Redis serves 80% hits and forwards ONLY 20% read misses + 100% writes to DB!
    const rtNodes: SystemNode[] = [
      {
        id: 'u1',
        type: 'traffic',
        label: 'Users',
        position: { x: 0, y: 0 },
        config: { volume: 10000, unitName: 'requests', timeUnit: 'sec', readPercent: 80 }, // 8000 R/s + 2000 W/s
      },
      {
        id: 's1',
        type: 'server',
        label: 'App',
        pattern: 'App Server',
        position: { x: 250, y: 0 },
        config: { machineSize: 'large' },
      },
      {
        id: 'c1',
        type: 'cache',
        label: 'Redis',
        position: { x: 500, y: 0 },
        config: { cacheStrategy: 'read_through', hitRatePct: 80, machineSize: 'small' },
      },
      {
        id: 'db1',
        type: 'database',
        label: 'DB',
        pattern: 'Primary DB',
        position: { x: 750, y: 0 },
        config: { dbEngine: 'nosql', machineSize: 'small' },
      },
    ];
    const rtEdges = [
      { id: 'e1', source: 'u1', target: 's1', kind: 'traffic' as const },
      { id: 'e2', source: 's1', target: 'c1', kind: 'traffic' as const },
      { id: 'e3', source: 'c1', target: 'db1', kind: 'traffic' as const },
    ];
    const rtSim = runSimulation(rtNodes, rtEdges, baseScenario);
    expect(rtSim.nodeMetrics['c1'].cacheHitRps).toBeCloseTo(6400, 1); // 80% of 8000 R/s
    expect(rtSim.edgeFlows['e3'].readRps).toBeCloseTo(1600, 1); // 20% Read Misses
    expect(rtSim.edgeFlows['e3'].writeRps).toBeCloseTo(2000, 1); // 100% Writes

    // 2. Hybrid wiring (App -> Redis -> DB AND App -> DB simultaneously!):
    //    - Read-Through: Reads go 100% via Redis (only 20% misses reach DB), Writes go 100% directly App -> DB (ZERO double-counting!)
    const hybridEdges = [
      ...rtEdges,
      { id: 'e-direct-db', source: 's1', target: 'db1', kind: 'traffic' as const },
    ];
    const hybridRtSim = runSimulation(rtNodes, hybridEdges, baseScenario);
    expect(hybridRtSim.edgeFlows['e2'].readRps).toBeCloseTo(8000, 1);
    expect(hybridRtSim.edgeFlows['e2'].writeRps).toBe(0);
    expect(hybridRtSim.edgeFlows['e-direct-db'].readRps).toBe(0);
    expect(hybridRtSim.edgeFlows['e-direct-db'].writeRps).toBeCloseTo(2000, 1);
    expect(hybridRtSim.nodeMetrics['db1'].incomingRps).toBeCloseTo(3600, 1); // Exact 1600 misses + 2000 writes!

    // 3. Write-Through vs Write-Behind (even with redundant App -> DB link, ZERO double-writes!):
    //    - Write-Through: slower writes (~11.5ms) + 100% writes hit DB synchronously (2000 W/s)
    //    - Write-Behind: fast writes (<1ms) + async batch coalescing reduces DB writes by 4x (500 W/s)!
    const wtNodes = rtNodes.map((n) =>
      n.id === 'c1' ? { ...n, config: { ...n.config, cacheStrategy: 'write_through' } } : n
    );
    const wbNodes = rtNodes.map((n) =>
      n.id === 'c1' ? { ...n, config: { ...n.config, cacheStrategy: 'write_behind' } } : n
    );
    const wtSim = runSimulation(wtNodes, hybridEdges, baseScenario);
    const wbSim = runSimulation(wbNodes, hybridEdges, baseScenario);

    expect(wtSim.edgeFlows['e-direct-db'].totalRps).toBe(0); // Never double-writes DB!
    expect(wtSim.edgeFlows['e3'].writeRps).toBeCloseTo(2000, 1); // 100% synchronous writes
    expect(wbSim.edgeFlows['e3'].writeRps).toBeCloseTo(500, 1); // 25% coalesced async batch writes (4x reduction!)
    expect(wtSim.nodeMetrics['c1'].latencyMs).toBeGreaterThan(wbSim.nodeMetrics['c1'].latencyMs);

    // 4. Memory Eviction Check: 24 GB working set on 12 GB usable RAM (Small) cuts effective hit rate in half (80% -> 40%)!
    const oomNodes = rtNodes.map((n) =>
      n.id === 'c1'
        ? {
            ...n,
            config: {
              ...n.config,
              memoryTrackingEnabled: true,
              hotKeysMillions: 24,
              avgValueKb: 1,
            },
          }
        : n
    );
    const oomSim = runSimulation(oomNodes, rtEdges, baseScenario);
    expect(oomSim.nodeMetrics['c1'].status).toBe('warning');
    expect(oomSim.nodeMetrics['c1'].cacheHitRps).toBeCloseTo(3200, 1);
    expect(oomSim.edgeFlows['e3'].readRps).toBeCloseTo(4800, 1);

    // 5. Exact 100.0% capacity invariant across ALL 4 strategies and Read/Write mixes!
    for (const strategy of ['cache_aside', 'read_through', 'write_through', 'write_behind'] as const) {
      for (const readPct of [100, 80, 50, 0]) {
        const cfg = { cacheStrategy: strategy, hitRatePct: 80, machineSize: 'large' };
        const capRps = estimateCacheCapacityRps(cfg, readPct / 100);
        const res = runSimulation(
          [
            {
              id: 'u1',
              type: 'traffic',
              label: 'Users',
              position: { x: 0, y: 0 },
              config: { volume: capRps * 60, unitName: 'requests', timeUnit: 'min', readPercent: readPct },
            },
            {
              id: 'c1',
              type: 'cache',
              label: 'Redis',
              position: { x: 300, y: 0 },
              config: cfg,
            },
          ],
          [{ id: 'e1', source: 'u1', target: 'c1', kind: 'traffic' }],
          baseScenario
        );
        expect(res.nodeMetrics['c1'].utilizationPct).toBeCloseTo(100, 2);
        expect(res.nodeMetrics['c1'].droppedRps).toBe(0);
      }
    }
  });
});
