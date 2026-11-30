import { readFile } from "node:fs/promises";
import { createDocumentLoader } from "./document-loader.mjs";

const loader = createDocumentLoader((name, signal) =>
  readFile(new URL(`../${name}`, import.meta.url), { encoding: "utf8", signal }),
);

loader.onLoaded((name, from) => console.log(`${name} from ${from}`));
await Promise.all(["README.md", "CONTRIBUTING.md"].map((name) => loader.load(name)));
await loader.load("README.md");
