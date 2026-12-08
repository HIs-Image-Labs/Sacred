/**
 * "Go to /" must reach app/index, which decides between welcome, onboarding and
 * tabs. When the welcome screen was (onboarding)/index it also answered to "/",
 * so a signed-in user was bounced back to welcome after every sign-in, and
 * "Get Started" appeared to do nothing.
 *
 * The route tree is read from app/ so that adding a clashing file fails here.
 */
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

const routes = Object.fromEntries(
  routeFiles(APP_DIR).map((name) => [
    name,
    name.endsWith('_layout') ? () => <Stack /> : () => <Text>{`screen:${name}`}</Text>,
  ])
);

it.each(['/sign-up', '/sign-in'])('replace("/") from %s reaches the root decision', (from) => {
  renderRouter(routes, { initialUrl: from });

  act(() => router.replace('/'));

  expect(screen.getByText('screen:index')).toBeTruthy();
});
