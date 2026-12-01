/**
 * Tests for choosing which apps get paused.
 *
 * The screen this backs used to be a hand-written grid of brand tiles whose
 * ids ('instagram', 'tiktok', …) were stored and then ignored: iOS gives no
 * way to shield an app by bundle id, so none of it could ever block anything.
 * The real selection lives behind Apple's FamilyActivityPicker and comes back
 * as opaque counts, which is what these tests pin down.
 */

import { Platform } from 'react-native';

describe('selection summaries', () => {
    let service: typeof import('@/services/iosScreenTime');

    beforeEach(() => {
        jest.resetModules();
        Platform.OS = 'ios';
        jest.spyOn(console, 'warn').mockImplementation(() => {});
        service = require('@/services/iosScreenTime');
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('counts apps, categories and websites together', () => {
        expect(
            service.countSelectedItems({
                applicationCount: 3,
                categoryCount: 2,
                webDomainCount: 1,
                hasSelection: true,
            })
        ).toBe(6);

        expect(service.countSelectedItems(service.EMPTY_APP_SELECTION)).toBe(0);
    });
});

describe('selectAppsToBlock with the native module present', () => {
    const loadService = (native: Record<string, unknown>) => {
        jest.resetModules();
        Platform.OS = 'ios';
        const { NativeModules } = require('react-native');
        NativeModules.PrayerScreenTimeManager = native;
        return require('@/services/iosScreenTime') as typeof import('@/services/iosScreenTime');
    };

    afterEach(() => {
        const { NativeModules } = require('react-native');
        delete NativeModules.PrayerScreenTimeManager;
        jest.restoreAllMocks();
    });

    it('returns what the user picked', async () => {
        const picked = {
            applicationCount: 4,
            categoryCount: 1,
            webDomainCount: 0,
            hasSelection: true,
            cancelled: false,
        };
        const native = {
            selectAppsToBlock: jest.fn().mockResolvedValue(picked),
            getBlockedAppSelection: jest.fn().mockResolvedValue(picked),
            clearBlockedAppSelection: jest.fn().mockResolvedValue({
                applicationCount: 0,
                categoryCount: 0,
                webDomainCount: 0,
                hasSelection: false,
            }),
        };
        const service = loadService(native);

        await expect(service.selectAppsToBlock()).resolves.toEqual(picked);
        expect(native.selectAppsToBlock).toHaveBeenCalledTimes(1);

        await expect(service.getBlockedAppSelection()).resolves.toEqual(picked);

        await expect(service.clearBlockedAppSelection()).resolves.toEqual(
            service.EMPTY_APP_SELECTION
        );
    });

    it('propagates a missing-authorization rejection so the UI can prompt', async () => {
        const service = loadService({
            selectAppsToBlock: jest
                .fn()
                .mockRejectedValue(new Error('NOT_AUTHORIZED')),
        });

        // Deliberately not swallowed: without Screen Time access the picker
        // cannot be shown, and the caller needs to say so rather than silently
        // leave the user with an unchanged selection.
        await expect(service.selectAppsToBlock()).rejects.toThrow('NOT_AUTHORIZED');
    });

    it('falls back to an empty summary if the native read fails', async () => {
        const service = loadService({
            getBlockedAppSelection: jest.fn().mockRejectedValue(new Error('boom')),
        });

        await expect(service.getBlockedAppSelection()).resolves.toEqual(
            service.EMPTY_APP_SELECTION
        );
    });
});

describe('describeSelection', () => {
    let describeSelection: typeof import('@/services/iosScreenTime').describeSelection;

    beforeEach(() => {
        jest.resetModules();
        ({ describeSelection } = require('@/services/iosScreenTime'));
    });

    const summary = (
        applicationCount: number,
        categoryCount: number,
        webDomainCount: number
    ) => ({
        applicationCount,
        categoryCount,
        webDomainCount,
        hasSelection: applicationCount + categoryCount + webDomainCount > 0,
    });

    it('reads naturally for each shape of selection', () => {
        expect(describeSelection(summary(0, 0, 0))).toBe('Not set up');
        expect(describeSelection(summary(1, 0, 0))).toBe('1 app');
        expect(describeSelection(summary(5, 0, 0))).toBe('5 apps');
        expect(describeSelection(summary(0, 1, 0))).toBe('1 category');
        expect(describeSelection(summary(0, 3, 0))).toBe('3 categories');
        expect(describeSelection(summary(2, 1, 4))).toBe('2 apps, 1 category, 4 sites');
    });

    it('omits the parts that are empty', () => {
        expect(describeSelection(summary(0, 0, 2))).toBe('2 sites');
        expect(describeSelection(summary(3, 0, 1))).toBe('3 apps, 1 site');
    });
});
