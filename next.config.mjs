/** @type {import("next").NextConfig} */
const config = {
  agentRules: false,
  devIndicators: false,
  poweredByHeader: false,
  // Keep builds within the CPU and process limits of small development environments.
  experimental: { workerThreads: true, webpackBuildWorker: false, useTypeScriptCli: false, cpus: 2 },
};

export default config;
