import type { ComponentConfig, TimeUnit, TrafficFlow } from '../types';
import {
  formatTrafficRate,
  volumeToRps,
  type ComponentPlugin,
  type NodeSimulationContext,
  type NodeSimulationOutput,
} from '../registry/ComponentPlugin';

export const trafficPlugin: ComponentPlugin = {
  meta: {
    type: 'traffic',
    name: 'Users / Traffic',
    shortName: 'Users',
    category: 'traffic',
    description: 'Entry point for user traffic in any unit you choose (clicks/min, notifications/sec, orders/hr).',
    icon: 'Users',
    accentColor: '#0284c7',
    tintBg: '#e0f2fe',
    hasInput: false,
    hasOutput: true,
    defaultPattern: 'Web & Mobile',
    patterns: [
      { label: 'Web & Mobile Clients', value: 'Web & Mobile' },
      { label: 'API Consumers', value: 'API Clients' },
      { label: 'IoT / Event Producers', value: 'Event Producers' },
      { label: 'Internal Services', value: 'Internal Traffic' },
    ],
  },
  defaultConfig: {
    unitName: 'requests',
    volume: 60000,
    timeUnit: 'min',
    readPercent: 80,
  },
  fields: [
    // Ordered intentionally: What we are measuring FIRST, then Volume & Time Window, then Dual Read/Write Split!
    {
      key: 'unitName',
      label: 'What are you measuring?',
      type: 'text',
      placeholder: 'e.g. clicks, notifications, messages',
      presets: ['requests', 'clicks', 'notifications', 'messages', 'orders'],
    },
    {
      key: 'volume',
      label: 'Traffic Volume',
      type: 'number',
      min: 1,
      max: 500_000_000,
      step: 1000,
    },
    {
      key: 'timeUnit',
      label: 'Time Window',
      type: 'select',
      options: [
        { label: 'Per Second (/sec)', value: 'sec' },
        { label: 'Per Minute (/min)', value: 'min' },
        { label: 'Per Hour (/hour)', value: 'hour' },
        { label: 'Per Day (/day)', value: 'day' },
      ],
    },
    {
      key: 'readPercent',
      label: 'Read vs. Write Split',
      type: 'read_write_split',
      min: 0,
      max: 100,
      step: 5,
    },
  ],
  summarize(config: ComponentConfig, pattern?: string): string {
    const readPct = Math.round(Number(config.readPercent ?? 80));
    return `${pattern || 'Web & Mobile'} · ${readPct}R/${100 - readPct}W`;
  },
  simulate(
    _input: TrafficFlow,
    config: ComponentConfig,
    ctx: NodeSimulationContext
  ): NodeSimulationOutput {
    if (ctx.isDown) {
      return {
        outgoingFlow: { readRps: 0, writeRps: 0, dailyWriteGB: 0 },
        cacheHitRps: 0,
        droppedRps: 0,
        utilizationPct: 0,
        latencyMs: 0,
        projectedStorageGB: 0,
        storageLimitGB: 0,
        status: 'down',
        summaryTag: 'Paused',
      };
    }

    const baseVolume = Math.max(0, Number(config.volume ?? 60000));
    const timeUnit = (String(config.timeUnit ?? 'min') as TimeUnit) || 'min';
    const readPct = Math.min(100, Math.max(0, Number(config.readPercent ?? 80))) / 100;

    const totalRps = volumeToRps(baseVolume * ctx.scenario.trafficMultiplier, timeUnit);
    const readRps = totalRps * readPct;
    const writeRps = totalRps * (1 - readPct);

    const avgDailyWrites = (writeRps / 3) * 86400;
    const dailyWriteGB = (avgDailyWrites * 0.5) / (1024 * 1024);

    return {
      outgoingFlow: {
        readRps,
        writeRps,
        dailyWriteGB,
      },
      cacheHitRps: 0,
      droppedRps: 0,
      utilizationPct: totalRps > 0 ? Math.min(100, Math.max(15, Math.log10(totalRps * 60 + 1) * 16)) : 0,
      latencyMs: 0,
      projectedStorageGB: 0,
      storageLimitGB: 0,
      status: totalRps > 0 ? 'healthy' : 'idle',
      summaryTag: formatTrafficRate(totalRps, ctx.displayUnit),
    };
  },
};
