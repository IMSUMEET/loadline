import type { StarterTemplate } from './types';

export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: 'fresh-users',
    name: 'Untitled Design',
    tagline: 'Clean canvas with Users traffic + whiteboard notes & shapes ready to build.',
    badge: 'Fresh',
    designNotes: '',
    scenario: { trafficMultiplier: 1, isSimulating: true },
    nodes: [
      {
        id: 'users-1',
        type: 'traffic',
        label: 'Users',
        pattern: 'Web & Mobile',
        notes: '',
        showNoteOnCanvas: true,
        position: { x: 240, y: 170 },
        config: {
          unitName: 'requests',
          volume: 60000,
          timeUnit: 'min',
          readPercent: 80,
        },
      },
    ],
    annotations: [],
    edges: [],
  },
];
