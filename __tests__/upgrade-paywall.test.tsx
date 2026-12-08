/**
 * The premium paywall cannot take money, so it must not be reachable.
 *
 * app/(modals)/upgrade.tsx was a mockup: hardcoded "$39.99 / year" and
 * "$4.99 / month", a "Start 7-Day Free Trial" button that called
 * router.back(), a "Restore" link that did nothing, and no IAP library in the
 * project at all. User.isPremium was never set by anything. A trial button
 * that silently does nothing is worse than no button, and a purchase flow
 * that cannot charge is an App Store rejection risk.
 *
 * These keep the route inert until a real purchase stack exists behind it.
 */
import React from 'react';
import fs from 'fs';
import path from 'path';
import { render, screen } from '@testing-library/react-native';

jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text } = require('react-native');
  return {
    Redirect: ({ href }: { href: string }) => <Text>{`redirect:${href}`}</Text>,
    useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  };
});

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

import UpgradeScreen from '@/app/(modals)/upgrade';

const ROOT = path.join(__dirname, '..');
const UPGRADE_SOURCE = fs.readFileSync(
  path.join(ROOT, 'app', '(modals)', 'upgrade.tsx'),
  'utf8'
);

describe('the upgrade route', () => {
  it('sends the user away instead of showing a paywall', () => {
    render(<UpgradeScreen />);

    expect(screen.getByText(/^redirect:/)).toBeTruthy();
  });

  it('shows no price', () => {
    render(<UpgradeScreen />);

    // Any currency figure on screen would be a price this app cannot charge.
    expect(screen.queryByText(/\$\s?\d/)).toBeNull();
    expect(screen.queryByText(/\/\s?(year|month)/i)).toBeNull();
  });

  it('offers no trial, purchase or restore', () => {
    render(<UpgradeScreen />);

    expect(screen.queryByText(/trial/i)).toBeNull();
    expect(screen.queryByText(/restore/i)).toBeNull();
    expect(screen.queryByText(/subscribe|upgrade|go premium/i)).toBeNull();
  });
});

describe('the upgrade source', () => {
  it('hardcodes no prices', () => {
    // Apple requires prices read from the store's localized offerings, so a
    // literal price is wrong even once purchasing works.
    expect(UPGRADE_SOURCE).not.toMatch(/\$\s?\d/);
  });

  it('says what has to be built before it can ship', () => {
    const header = UPGRADE_SOURCE.slice(0, UPGRADE_SOURCE.indexOf('import'));

    expect(header).toMatch(/in-app purchase|IAP/i);
    expect(header).toMatch(/offerings|localized price|store-sourced/i);
    expect(header).toMatch(/restore/i);
    expect(header).toMatch(/receipt/i);
    expect(header).toMatch(/isPremium/);
  });

  it('is not registered as a modal the app navigates to', () => {
    const layout = fs.readFileSync(
      path.join(ROOT, 'app', '(modals)', '_layout.tsx'),
      'utf8'
    );

    expect(layout).not.toMatch(/name="upgrade"/);
  });
});

describe('the project', () => {
  it('has no in-app purchase library, so the paywall stays hidden', () => {
    // A tripwire, not a ban: whoever adds the SDK should land here and build
    // the real flow in upgrade.tsx rather than un-hiding the mockup.
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });

    expect(
      deps.filter((name) => /purchases|iap|in-app-purchase|revenuecat|storekit/i.test(name))
    ).toEqual([]);
  });
});
