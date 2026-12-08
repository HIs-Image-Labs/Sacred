/**
 * There is one prayer session screen, and both ways into a prayer reach it.
 *
 * app/prayer-session.tsx and app/(modals)/active-prayer.tsx used to be rival
 * screens: the first was the only one that could unblock apps, the second was
 * the only one Home and the intercept screen could reach. The surviving screen
 * answers at /(modals)/active-prayer, which is the route Home already pushes.
 */
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

import React from 'react';
import fs from 'fs';
import path from 'path';
import { Text } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { router, Stack } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import { PrayerLockScreen } from '@/components/PrayerLockScreen';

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

describe('the prayer session route', () => {
  it('lives at (modals)/active-prayer', () => {
    expect(files).toContain('(modals)/active-prayer');
  });

  it('has no rival screen at the app root', () => {
    expect(files).not.toContain('prayer-session');
  });

  it('is reachable at the path Home pushes', () => {
    renderRouter(routes, { initialUrl: '/' });

    act(() => router.push('/(modals)/active-prayer'));

    expect(screen.getByText('screen:(modals)/active-prayer')).toBeTruthy();
  });
});

describe('the lock screen', () => {
  it('sends a scheduled prayer to the modal prayer screen', () => {
    const layout = fs.readFileSync(path.join(APP_DIR, '_layout.tsx'), 'utf8');

    expect(layout).toContain("router.push('/(modals)/active-prayer')");
    expect(layout).not.toContain('/prayer-session');
  });

  it('labels its actions for a screen reader', () => {
    const { getByLabelText } = render(
      <PrayerLockScreen visible onDismiss={jest.fn()} onStartPrayer={jest.fn()} />
    );

    expect(getByLabelText('Begin this prayer')).toBeTruthy();
    expect(getByLabelText('Dismiss this prayer reminder')).toBeTruthy();
    expect(getByLabelText('Skip this prayer for now')).toBeTruthy();
  });

  it('starts the prayer when the user accepts the pause', () => {
    const onStartPrayer = jest.fn();
    const { getByText } = render(
      <PrayerLockScreen visible onStartPrayer={onStartPrayer} scheduleName="Morning Prayer" />
    );

    fireEvent.press(getByText('Begin Prayer'));

    expect(onStartPrayer).toHaveBeenCalled();
  });
});
