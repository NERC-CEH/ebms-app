require('dotenv').config({ silent: true });
const webpack = require('webpack');
const appConfig = require('@flumens/webpack-config');
const CopyPlugin = require('copy-webpack-plugin');

const required = [
  'APP_BACKEND_CLIENT_ID',
  'APP_BACKEND_CLIENT_PASS',
  'APP_MAPBOX_MAP_KEY',
  'APP_SENTRY_KEY',
  'APP_INDICIA_API_KEY',
  'APP_WAREHOUSE_ANON_TOKEN',
  'APP_WEATHER_SITE_API_KEY',
];

const development = {
  APP_BACKEND_URL: '',
  APP_BACKEND_INDICIA_URL: '',
  APP_DATABASE_NAME: '',
};

appConfig.plugins.unshift(
  new webpack.EnvironmentPlugin(required),
  new webpack.EnvironmentPlugin(development)
);

// Linked @flumens/models must use the app's Drizzle instance.
appConfig.resolve.alias = {
  ...appConfig.resolve.alias,
  'drizzle-orm': require('path').dirname(require.resolve('drizzle-orm')),
  // App and ESM Flumens imports must share the ESM map context.
  'react-map-gl/mapbox$': require
    .resolve('react-map-gl/mapbox')
    .replace(/\.cjs$/, '.js'),
};

// For capacitor sqlite
appConfig.resolve.fallback = { crypto: false };
appConfig.plugins.push(
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore
  new CopyPlugin({
    patterns: [
      { from: 'node_modules/sql.js/dist/sql-wasm.wasm', to: 'assets' },
    ],
  })
);

module.exports = appConfig;
