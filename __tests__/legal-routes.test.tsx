/**
 * The three information screens are reachable at the paths Settings pushes,
 * and registered in the modal stack.
 *
 * A screen that exists as a file but is not listed in app/(modals)/_layout.tsx
 * loads without the stack's own options, so it is worth asserting separately
 * from the push working.
 */
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

import React from 'react';
import fs from 'fs';
import path from 'path';
import { Text } from 'react-native';
import { act } from '@testing-library/react-native';
import { router, Stack } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';

const APP_DIR = path.join(__dirname, '..', 'app');

function routeFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(full);
    return path.relative(APP_DIR, full).replace(/\.tsx$/, '');
  });
}

const files = routeFiles(APP_DIR);

const routes = Object.fromEntries(
  files.map((name) => [
    name,
    name.endsWith('_layout') ? () => <Stack /> : () => <Text>{`screen:${name}`}</Text>,
  ])
);

const SCREENS = ['privacy', 'help', 'about'] as const;

describe.each(SCREENS)('the %s screen', (name) => {
  it('exists as a modal route', () => {
    expect(files).toContain(`(modals)/${name}`);
  });

  it('is reachable at the path Settings pushes', () => {
    renderRouter(routes, { initialUrl: '/' });

    act(() => router.push(`/(modals)/${name}`));

    expect(screen.getByText(`screen:(modals)/${name}`)).toBeTruthy();
  });

  it('is registered in the modal stack', () => {
    const layout = fs.readFileSync(path.join(APP_DIR, '(modals)', '_layout.tsx'), 'utf8');

    expect(layout).toContain(`<Stack.Screen name="${name}" />`);
  });
});
