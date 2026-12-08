import path from 'path';
import type { NextConfig } from 'next';

const config: NextConfig = {
  // Plain files in out/, so any static host can serve the site.
  output: 'export',
  // The privacy policy and FAQ are imported from ../lib, the text the app shows.
  turbopack: { root: path.join(__dirname, '..') },
};

export default config;
