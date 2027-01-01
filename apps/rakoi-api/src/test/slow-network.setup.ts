import { setDefaultAutoSelectFamilyAttemptTimeout } from "node:net";
import { retryConnect } from "./retry-connect";

// The CI runner reaches Neon over Wi-Fi, where opening a connection often takes
// longer than the 250 ms Node allows each address before it drops the attempt.
setDefaultAutoSelectFamilyAttemptTimeout(2_500);

// The Neon HTTP driver sends its queries through the global fetch.
globalThis.fetch = retryConnect(globalThis.fetch) as typeof fetch;
