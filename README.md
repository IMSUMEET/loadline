<div align="center">

# Loadline

**Interactive, local-first system design studio & live traffic simulator.**

Design clean architecture diagrams with sculpted 2.5D infrastructure components, whiteboard notes & shapes — then hit your design with real traffic, fail components, and watch what breaks before writing a line of code.

![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=0f172a)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white)
![Vitest](https://img.shields.io/badge/Tests-15%20Passing-10B981?style=flat-square&logo=vitest&logoColor=white)

<br />

![Loadline Live Simulation & Thundering Herd Demo](docs/assets/hero-demo.gif)

*Live 7.0M req/min URL Shortener simulation: pausing **Redis Cache** triggers a real **Thundering Herd** that crashes **URL Read Replica** (`196%`) while **URL Primary DB** stays healthy (`29%`).*

</div>

---

## Why Loadline?

Static diagram tools are great for drawing boxes and arrows, but they never tell you when an architecture will catch fire in production.

Loadline combines a **light-mode, zero-subscription whiteboard** (freeform arrows, sticky notes, procedural clouds, custom typography, PNG/JSON export) with a **framework-agnostic simulation engine** grounded in real hardware & distributed-systems math:

- **100% Local-First & Private** — runs entirely in your browser with automatic `localStorage` persistence and JSON/PNG export.
- **Real Component Physics** — B-Tree vs. LSM-Tree database trade-offs, Cache-Aside vs. Read-Through vs. Write-Through vs. Write-Behind caching topologies, L7 Load Balancer queueing algorithms, API Gateway URL routing & HTTP 429 rate limiting, and strict conservation of traffic.
- **Clean Pluggable Architecture** — every infrastructure component is a self-contained plugin (`ComponentPlugin` + `ComponentRegistry`) with zero React imports in `src/engine/`.

---

## Visual Tour

### Full-Bleed Architecture Canvas & Live Telemetry
Design with sculpted 2.5D hardware components alongside pastel sticky notes, shapes, and zoom-scaled arrow labels. Particle speed and density scale proportionally to live flow, so `20%` cache misses and `1%` write streams visibly move slower and sparser than `100%` ingress traffic.

![URL Shortener Full Architecture Overview](docs/assets/architecture-overview.png)

### Visual 2.5D Component Library & Tabbed Inspector
Drop or drag components from the floating top **Components** tray, and configure every node in a calm, flat **Style · Configure · Notes** sidebar with collapsible **Developer Options** (closed and off by default).

![Component Library and Redis Inspector](docs/assets/inspector-redis.png)

### Chaos Testing & Live Failure Simulation
Pause any node or drag the global load multiplier to test failure modes in real time. Below, pausing **Redis Cache** shifts `6.93M/min` of reads onto **URL Read Replica**, immediately flagging the overload (`196%`) and stalling incoming traffic with red drop markers while isolated writes on **URL Primary DB** continue unaffected.

![Live Thundering Herd Failure Simulation](docs/assets/thundering-herd.png)

---

## Built-In Components & Simulation Physics

| Component | What It Models | Developer Options (Optional) |
| :--- | :--- | :--- |
| **Users** (`traffic`) | Custom units (`requests/min`, `notifications/sec`, `orders/hour`), volume stepper, Read/Write split | Granular URL endpoints (`GET /{code}`, `POST /api/urls`, `/monitoring`) with strict `100%` share balancing & custom packet colors |
| **API Gateway** (`api_gateway`) | Tiered throughput (`STD / PRO / EDGE`), URL routing precedence (`Exact > Prefix > R/W > *`), HTTP 404 unrouted detection | HTTP `429` Rate Limiting (with live shed badges & red drop packets), Auth/JWT latency & CPU overhead, custom RPS ceiling |
| **Load Balancer** (`load_balancer`) | L7 bandwidth math (`Gbps ÷ payload KB`), 5 working algorithms (`Round Robin`, `Weighted RR`, `Least Connections`, `Least Response Time`, `IP Hash`), live target distribution | Automatic Failover (off by default so outages visibly drop load), custom bandwidth/payload/RPS overrides |
| **Server** (`server`) | Single-node vertical scaling (`S` to `MAX` 96 vCPU), role profiles (`App Server`, `Web Server`, `Compute API`, `Worker`), Read/Write CPU cost weighting | Custom `vCPU`, `RAM (GB)`, and benchmarked max RPS override |
| **Redis Cache** (`cache`) | All 4 caching topologies (**Cache-Aside**, **Read-Through**, **Write-Through**, **Write-Behind** with 4× async write coalescing), configurable hit rate, ElastiCache `r7g` sizing | Working-set RAM & LRU eviction check (automatically degrades hit rate when hot keys exceed 75% usable RAM), custom ops/sec ceiling |
| **Database** (`database`) | Single-node **Relational SQL (B-Tree)** (faster reads, WAL/MVCC write bottleneck) vs. **NoSQL (LSM-Tree)** (4.8× faster writes, SSTable read amplification), `Read Replica` direct-write rejection | Single-node disk storage check (`Records × Avg KB` vs. disk limit to flag sharding thresholds), custom Read/Write QPS limits |

---

## Whiteboard & Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `H` | Pan mode (default) |
| `V` | Select / multi-select mode |
| `A` | Draw freeform or hooked arrow (auto-upgrades to live Traffic between components) |
| `S` | Add whiteboard shape (`Rounded`, `Circle`, `Diamond`, `Triangle`, procedural `Cloud`) |
| `N` | Add sticky note (`Hand`, `Sans`, or `Mono` font) |
| `T` | Add freeform text label |
| `⌘/Ctrl + C` · `V` · `D` | Copy, paste, and duplicate components, annotations, and internal arrows |
| `⌘/Ctrl + Z` · `⇧Z` | Undo / Redo |
| Double-click arrow | Add or edit inline label |

---

## Architecture

```text
src/
├── engine/                     # Pure TypeScript simulation engine (zero React imports)
│   ├── registry/               # ComponentPlugin interface & ComponentRegistry
│   ├── plugins/                # traffic, apiGateway, loadBalancer, server, cache, database
│   ├── advisor/                # Extensible architecture verdict rules
│   ├── simulator.ts            # Topological flow solver, LB equilibrium & cache topologies
│   ├── templates.ts            # Starter blueprints (URL Shortener, Fresh Canvas)
│   └── __tests__/              # 15 Vitest suites locking math & conservation invariants
├── store/                      # Zustand workspace state, undo/redo, clipboard, localStorage
└── ui/                         # React Flow canvas, 60fps Canvas particle layer, 2.5D SVGs & Inspector
```

Every component plugin enforces a strict **Single Source of Truth**: displayed capacity in the Inspector is computed by the exact same function used by `runSimulation()`, guaranteed by automated tests to equal `100.0%` utilization across every tier and Read/Write mix.

---

## Quick Start

**Prerequisites:** Node.js `>= 20`

```bash
git clone https://github.com/IMSUMEET/loadline.git
cd loadline
npm install
npm run dev
```

### Scripts

```bash
npm run dev      # Start local Vite dev server
npm test         # Run all simulation & math invariant tests (Vitest)
npm run build    # Type-check (tsc -b) and build production bundle
```

---

## Planned Components

- [ ] **CDN / Edge Cache** (geographic edge offload for static & viral reads)
- [ ] **Message Queue / Stream** (Kafka / SQS async buffering & backpressure)
- [ ] **Sharding Router** (visual hash/range partitioning across multiple DB shards)
- [ ] **Analytics / OLAP Store** (ClickHouse / BigQuery batch ingest)
