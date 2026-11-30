import { mapAsyncIterable, retry, SingleFlight } from "async-toolkit";

async function* labels() {
  yield "queued";
  yield "active";
}

const lengths: AsyncIterable<number> = mapAsyncIterable(labels(), 2, (label, index) => {
  return label.length + index;
});
// @ts-expect-error the mapper receives a string from the source
mapAsyncIterable(labels(), 2, (label: number) => label * 2);

const flights = new SingleFlight<string, number>();
const result: Promise<number> = flights.run("retry", () => retry(() => 42, { jitter: "full" }));
// @ts-expect-error operations must return the declared value type
flights.run("text", () => "unavailable");
// @ts-expect-error jitter only accepts the documented modes
retry(() => 1, { jitter: "sometimes" });
