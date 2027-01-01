import { setDefaultAutoSelectFamilyAttemptTimeout } from "node:net";
import { retryConnect } from "./retry-connect";

// From a CI runner with a slow connection to Neon, opening one often takes
// longer than the 250 ms Node allows each address before it drops the attempt.
setDefaultAutoSelectFamilyAttemptTimeout(2_500);

// The Neon HTTP driver sends its queries through the global fetch.
globalThis.fetch = retryConnect(globalThis.fetch) as typeof fetch;
