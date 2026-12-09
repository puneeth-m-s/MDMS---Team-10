// Live meter reading simulator for MDMS.
// Posts realistic hourly/daily consumption updates to POST /readings/ingest every 10-30s.
// Usage:
//   node scripts/simulateReadings.mjs
//   node scripts/simulateReadings.mjs --interval 10 --demo
//   node scripts/simulateReadings.mjs --once --spike

const API_URL = (process.env.API_URL ?? "http://localhost:3000").replace(
  /\/+$/,
  "",
);
const EMAIL = process.env.SIM_EMAIL ?? "meera.kulkarni@meterwise.in";
const PASSWORD = process.env.SIM_PASSWORD ?? "Mdms@123";

// Typical household diurnal profile (kWh weight per UTC hour), matching HourlyTopUp.cs.
const PROFILE = [
  0.25, 0.2, 0.2, 0.2, 0.25, 0.4, 0.7, 0.9, 0.8, 0.6, 0.5, 0.5, 0.55, 0.5, 0.45,
  0.5, 0.6, 0.8, 1.1, 1.3, 1.4, 1.2, 0.8, 0.4,
];

function parseArgs(argv) {
  const args = {
    interval: 15,
    demo: false,
    spike: false,
    gap: false,
    once: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--demo") args.demo = true;
    else if (arg === "--spike") args.spike = true;
    else if (arg === "--gap") args.gap = true;
    else if (arg === "--once") args.once = true;
    else if (arg === "--interval" && argv[i + 1]) {
      const parsed = Number(argv[++i]);
      if (Number.isFinite(parsed) && parsed >= 2) args.interval = parsed;
    }
  }
  return args;
}

async function login() {
  const res = await fetch(`${API_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  if (!res.ok) {
    throw new Error(`Login failed (${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  return data.token;
}

async function fetchActiveMeters(token) {
  const res = await fetch(`${API_URL}/meters?status=Active&_per_page=100`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) return null;
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Failed to fetch meters (${res.status}): ${body}`);
  }
  const payload = await res.json();
  return Array.isArray(payload) ? payload : (payload?.data ?? []);
}

async function postReadings(token, readings) {
  const res = await fetch(`${API_URL}/readings/ingest`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ readings }),
  });
  if (res.status === 401) return null;
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Ingest failed (${res.status}): ${body}`);
  }
  return await res.json();
}

function buildTickReadings(meters, tick, opts) {
  const now = new Date();
  const hourWeight = PROFILE[now.getUTCHours()] ?? 0.6;
  const scalePerTick = Math.max(0.05, opts.interval / 3600); // fraction of an hour per tick
  const readings = [];

  const triggerSpike =
    opts.spike ||
    (opts.demo && tick % 2 === 0) ||
    (!opts.demo && Math.random() < 0.15);
  const triggerGap =
    opts.gap ||
    (opts.demo && tick % 3 === 0) ||
    (!opts.demo && Math.random() < 0.15);

  const spikeIndex = triggerSpike
    ? opts.demo
      ? 0
      : Math.floor(Math.random() * meters.length)
    : -1;
  const gapIndex =
    triggerGap && meters.length > 1
      ? opts.demo
        ? meters.length - 1
        : Math.floor(Math.random() * meters.length)
      : -1;

  meters.forEach((meter, index) => {
    if (index === gapIndex) return; // intentional gap so inactivity/gap alerts can trigger

    const base =
      hourWeight *
      (0.8 + Math.random() * 0.4) *
      Math.max(0.25, scalePerTick * 12);
    const isSpike = index === spikeIndex;
    const consumption =
      Math.round((isSpike ? base * 6.5 + 12 : base) * 100) / 100;

    readings.push({
      meterId: meter.id,
      timestamp: now.toISOString(),
      consumption,
      notes: isSpike ? "Simulated spike" : "Simulated live reading",
    });
  });

  return {
    readings,
    spikeMeter: spikeIndex >= 0 ? meters[spikeIndex]?.id : null,
    gapMeter: gapIndex >= 0 ? meters[gapIndex]?.id : null,
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  console.log(
    `MDMS Reading Simulator starting -> ${API_URL} (interval=${opts.interval}s, demo=${opts.demo})`,
  );

  let token = await login();
  let tick = 0;

  const runTick = async () => {
    tick++;
    let meters = await fetchActiveMeters(token);
    if (!meters) {
      token = await login();
      meters = await fetchActiveMeters(token);
    }
    if (!Array.isArray(meters) || meters.length === 0) {
      console.log(`[tick ${tick}] No active meters found.`);
      return;
    }

    const { readings, spikeMeter, gapMeter } = buildTickReadings(
      meters,
      tick,
      opts,
    );
    let result = await postReadings(token, readings);
    if (!result) {
      token = await login();
      result = await postReadings(token, readings);
    }

    const tags = [
      spikeMeter ? `spike=${spikeMeter}` : null,
      gapMeter ? `gap=${gapMeter}` : null,
    ]
      .filter(Boolean)
      .join(", ");
    console.log(
      `[tick ${tick}] ${new Date().toLocaleTimeString()} -> accepted=${result.accepted}, skipped=${result.skipped}${tags ? ` (${tags})` : ""}`,
    );
  };

  await runTick();
  if (opts.once) return;

  const timer = setInterval(() => {
    runTick().catch((err) =>
      console.error(`[tick ${tick}] Error:`, err.message),
    );
  }, opts.interval * 1000);

  const shutdown = () => {
    clearInterval(timer);
    console.log("\nSimulator stopped.");
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("Simulator failed:", err.message);
  process.exit(1);
});
