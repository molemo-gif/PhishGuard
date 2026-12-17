import { authedPost } from "./scanApi.js";

/** Runs the accuracy benchmark. The server checks that you are a platform administrator signed in with 2FA. */
export const runBenchmarkApi = (rows) => authedPost("/api/benchmark", { rows });
