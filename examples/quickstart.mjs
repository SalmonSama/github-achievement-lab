import { mapLimit, retry, sleep } from "../dist/index.js";

const jobs = [
  { name: "lint", durationMs: 30 },
  { name: "test", durationMs: 10 },
  { name: "build", durationMs: 20 },
];

const results = await mapLimit(jobs, 2, ({ name, durationMs }) =>
  retry(async (attempt) => {
    await sleep(durationMs);
    if (name === "test" && attempt === 1) throw new Error("worker busy");
    return { name, attempts: attempt };
  }, { attempts: 2, initialDelayMs: 10 }),
);

console.log(results);
