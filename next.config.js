/** @type {import('next').NextConfig} */
const { codeInspectorPlugin } = require('code-inspector-plugin');

const nextConfig = {
  reactStrictMode: true,
  webpack: (config, { dev, isServer }) => {
    config.plugins.push(codeInspectorPlugin({ bundler: 'webpack',     showSwitch: true,
      hotKeys: ['altKey'],}));
    return config;
  },
};

module.exports = nextConfig;
