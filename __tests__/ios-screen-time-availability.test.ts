/**
 * Regression test: a build without the PrayerScreenTimeManager native module
 * must degrade quietly instead of throwing.
 *
 * The original implementation wrapped the missing module in a Proxy whose `get`
 * trap threw, so every Screen Time call produced a hard console error at
 * startup ("The package 'PrayerScreenTimeManager' doesn't seem to be linked").
 * App blocking is genuinely unavailable in Expo Go, on the Simulator, and in any
 * dev client built before the module was added — none of which is a fault
 * condition. Each entry point must resolve to a safe value and the linking
 * diagnostic must be logged once, not once per call.
 */

import { Platform } from 'react-native';

const PRAYER_SCHEDULE = [
    { id: 'p1', name: 'Morning Prayer', time: '07:00', duration: 5, enabled: true },
] as any;

describe('iosScreenTime without the native module', () => {
    let warnSpy: jest.SpyInstance;
    let errorSpy: jest.SpyInstance;
    let service: typeof import('@/services/iosScreenTime');

    beforeEach(() => {
        jest.resetModules();
        Platform.OS = 'ios';

        // Simulate a binary compiled without the native module.
        const { NativeModules } = require('react-native');
        delete NativeModules.PrayerScreenTimeManager;

        warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
        errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        jest.spyOn(console, 'log').mockImplementation(() => {});

        service = require('@/services/iosScreenTime');
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('reports the feature as unavailable', () => {
        expect(service.isScreenTimeAvailable()).toBe(false);
    });

    it('resolves every call to a safe value rather than throwing', async () => {
        await expect(service.checkScreenTimeAuthorization()).resolves.toBe('unavailable');
        await expect(service.requestScreenTimeAuthorization()).resolves.toBe(false);
        await expect(service.selectAppsToBlock()).resolves.toEqual({
            applicationCount: 0,
            categoryCount: 0,
            webDomainCount: 0,
            hasSelection: false,
            cancelled: true,
        });
        await expect(service.getBlockedAppSelection()).resolves.toEqual(
            service.EMPTY_APP_SELECTION
        );
        await expect(service.clearBlockedAppSelection()).resolves.toEqual(
            service.EMPTY_APP_SELECTION
        );
        await expect(service.applyShield()).resolves.toBe(false);
        await expect(service.setShieldActive('p1')).resolves.toBe(false);
        await expect(service.removeShield('p1')).resolves.toBe(false);
        await expect(service.setPrayerSessionActive(true)).resolves.toBe(false);
        await expect(service.schedulePrayerShields(PRAYER_SCHEDULE)).resolves.toBe(false);
        await expect(service.stopPrayerMonitoring()).resolves.toBe(false);
        await expect(service.initializeIOSScreenTime(PRAYER_SCHEDULE)).resolves.toBe(false);
    });

    it('never logs a console error, and warns about linking exactly once', async () => {
        await service.checkScreenTimeAuthorization();
        await service.schedulePrayerShields(PRAYER_SCHEDULE);
        await service.initializeIOSScreenTime(PRAYER_SCHEDULE);
        await service.setShieldActive('p1');

        expect(errorSpy).not.toHaveBeenCalled();

        const linkingWarnings = warnSpy.mock.calls.filter(([first]) =>
            typeof first === 'string' && first.includes("doesn't seem to be linked")
        );
        expect(linkingWarnings).toHaveLength(1);
    });
});

describe('iosScreenTime with the native module present', () => {
    it('delegates to the native module', async () => {
        jest.resetModules();
        Platform.OS = 'ios';

        const native = {
            checkScreenTimeAuthorization: jest.fn().mockResolvedValue('approved'),
            setShieldActive: jest.fn().mockResolvedValue(true),
            removeShield: jest.fn().mockResolvedValue(true),
            setPrayerSessionActive: jest.fn().mockResolvedValue(true),
        };
        const { NativeModules } = require('react-native');
        NativeModules.PrayerScreenTimeManager = native;

        const service: typeof import('@/services/iosScreenTime') = require('@/services/iosScreenTime');

        expect(service.isScreenTimeAvailable()).toBe(true);
        await expect(service.checkScreenTimeAuthorization()).resolves.toBe('approved');

        // These three were declared in the TS interface and called from
        // prayerInterruption.ts but had no native implementation at all.
        await expect(service.setShieldActive('p1')).resolves.toBe(true);
        expect(native.setShieldActive).toHaveBeenCalledWith('p1');

        await expect(service.removeShield('p1')).resolves.toBe(true);
        expect(native.removeShield).toHaveBeenCalledWith('p1');

        await expect(service.setPrayerSessionActive(true)).resolves.toBe(true);
        expect(native.setPrayerSessionActive).toHaveBeenCalledWith(true);

        delete NativeModules.PrayerScreenTimeManager;
    });
});
