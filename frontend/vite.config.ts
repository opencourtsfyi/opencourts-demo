/// <reference types="vitest" />
import { defineConfig } from 'vitest/config';

const DEFAULT_API_PROXY_TARGET = 'http://127.0.0.1:5000';
const API_PROXY_PATH = '/api';

// Forward same-origin `/api` requests to the Flask backend so the browser never
// makes a cross-origin call in dev or preview. Override the target with
// API_PROXY_TARGET when Flask runs on a different host or port.
const apiProxy = {
  [API_PROXY_PATH]: {
    target: process.env.API_PROXY_TARGET ?? DEFAULT_API_PROXY_TARGET,
    changeOrigin: true,
  },
};

export default defineConfig({
  server: { proxy: apiProxy },
  preview: { proxy: apiProxy },
  test: {
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      exclude: [
        'node_modules/**',
        'dist/**',
        'e2e/**',
        '**/*.test.ts',
        '*.config.*',
      ],
      thresholds: {
        lines: 70,
        functions: 70,
        branches: 70,
        statements: 70,
      },
    },
    projects: [
      {
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts'],
          environment: 'jsdom',
          globals: true,
        },
      },
      {
        test: {
          name: 'integration',
          include: ['tests/integration/**/*.test.ts'],
          environment: 'jsdom',
          globals: true,
        },
      },
    ],
  },
});
