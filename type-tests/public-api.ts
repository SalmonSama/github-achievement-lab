import {
  ConfigError,
  type ConfigIssue,
  readConfig,
  TaskQueue,
  TtlCache,
  TypedEmitter,
  withTimeout,
} from "async-toolkit";

interface JobEvents {
  started: [name: string, attempt: number];
  finished: [name: string, status: "ok" | "failed"];
}

const events = new TypedEmitter<JobEvents>();
events.on("started", (name, attempt) => {
  name.toUpperCase();
  attempt.toFixed();
});
events.emit("finished", "build", "ok");
// @ts-expect-error event names come from the event map
events.emit("finish", "build", "ok");
// @ts-expect-error started expects a number for its second argument
events.emit("started", "build", "1");

const config = readConfig({}, {
  CONCURRENCY: { type: "integer", default: 2 },
  QUIET: { type: "boolean", default: true },
});
const concurrency: number = config.CONCURRENCY;
const quiet: boolean = config.QUIET;
// @ts-expect-error a boolean field cannot have a numeric default
readConfig({}, { QUIET: { type: "boolean", default: 1 } });

const queue = new TaskQueue({ concurrency });
const result: Promise<boolean> = queue.enqueue(() => withTimeout(() => quiet, 100));
// @ts-expect-error an enqueued boolean does not produce a number
const wrongResult: Promise<number> = result;

const cache = new TtlCache<string, number>({ capacity: 2 });
cache.set("result", 1);
const cached: number | undefined = cache.get("result");
// @ts-expect-error this cache stores numbers
cache.set("result", "1");

const diagnostic: ConfigIssue | undefined = new ConfigError([]).issues[0];
