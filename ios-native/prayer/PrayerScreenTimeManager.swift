import Foundation
import FamilyControls
import ManagedSettings
import DeviceActivity
import SwiftUI
import UIKit
import React

@objc(PrayerScreenTimeManager)
class PrayerScreenTimeManager: NSObject {

  private let center = AuthorizationCenter.shared
  private let sharedDefaults = PrayerShield.defaults

  // MARK: - Authorization

  @objc
  func requestScreenTimeAuthorization(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    Task {
      do {
        try await center.requestAuthorization(for: .individual)
        resolve(true)
      } catch {
        // Not an exceptional condition for the caller: Screen Time is simply
        // unavailable (Simulator, no Apple Account, parental restriction).
        // Resolving false keeps the JS layer from logging a hard error.
        NSLog("⚠️ Screen Time authorization failed: \(error.localizedDescription)")
        resolve(false)
      }
    }
  }

  @objc
  func checkScreenTimeAuthorization(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    let status = center.authorizationStatus

    // iOS 26.4 added a second approved state. Without this it falls through to
    // the @unknown default and reports "unknown", which the JS layer reads as
    // "not authorized" and re-prompts a user who has in fact granted access.
    if #available(iOS 26.4, *), status == .approvedWithDataAccess {
      resolve("approved")
      return
    }

    // A plain `default` rather than `@unknown default`: the compiler cannot see
    // that the availability check above already handles .approvedWithDataAccess,
    // so an exhaustive switch warns on every build.
    switch status {
    case .notDetermined:
      resolve("notDetermined")
    case .denied:
      resolve("denied")
    case .approved:
      resolve("approved")
    default:
      resolve("unknown")
    }
  }

  // MARK: - App Selection

  /// Presents Apple's system app picker and stores whatever the user chooses.
  ///
  /// Resolves with a summary dictionary plus `cancelled`, so the JS layer can
  /// tell "picked nothing" apart from "dismissed the sheet".
  @objc
  func selectAppsToBlock(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      guard self.center.authorizationStatus != .notDetermined else {
        reject(
          "NOT_AUTHORIZED",
          "Screen Time access must be granted before apps can be selected.",
          nil
        )
        return
      }

      guard let presenter = Self.topViewController() else {
        reject("NO_PRESENTER", "No view controller available to present the picker.", nil)
        return
      }

      let current = PrayerAppSelection.load() ?? FamilyActivitySelection()

      // The picker calls back exactly once, but a stray double-tap on Done and
      // Cancel would otherwise resolve the same promise twice and crash RN.
      var finished = false

      let picker = AppSelectionPickerView(initialSelection: current) { selection in
        guard !finished else { return }
        finished = true

        presenter.dismiss(animated: true)

        guard let selection else {
          var summary = PrayerAppSelection.summary(for: PrayerAppSelection.load())
          summary["cancelled"] = true
          resolve(summary)
          return
        }

        PrayerAppSelection.save(selection)

        // A live shield must immediately reflect the new choice; otherwise the
        // user keeps staring at a shield over an app they just unblocked.
        PrayerShield.refresh()

        var summary = PrayerAppSelection.summary(for: selection)
        summary["cancelled"] = false
        NSLog("📱 App selection saved: \(summary)")
        resolve(summary)
      }

      let host = UIHostingController(rootView: picker)
      host.modalPresentationStyle = .formSheet
      host.isModalInPresentation = true
      presenter.present(host, animated: true)
    }
  }

  /// Returns the stored selection summary without presenting any UI.
  @objc
  func getBlockedAppSelection(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    resolve(PrayerAppSelection.summary(for: PrayerAppSelection.load()))
  }

  /// Forgets the stored selection. Any shield currently up is re-applied so it
  /// stops shielding apps the user has just deselected.
  @objc
  func clearBlockedAppSelection(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    PrayerAppSelection.clear()

    PrayerShield.refresh()

    resolve(PrayerAppSelection.summary(for: nil))
  }

  // MARK: - Shield Management

  @objc
  func applyShield(
    _ appTokens: [String],
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    PrayerShield.apply()
    resolve(true)
  }

  /// Records that a prayer was prayed and unblocks, unless another unprayed
  /// window is still open. An empty id unblocks everything.
  @objc
  func removeShield(
    _ scheduleId: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    if scheduleId.isEmpty {
      PrayerShield.clear()
    } else {
      PrayerShield.markCompleted(scheduleId)
      PrayerShield.refresh()
    }
    resolve(true)
  }

  /// The unprayed window that is blocking apps now, or null.
  @objc
  func getActivePrayer(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    guard let window = PrayerShield.activeWindows().first else {
      resolve(nil)
      return
    }
    resolve([
      "scheduleId": window.prayer.id,
      "name": window.prayer.name,
      "duration": window.prayer.duration,
    ])
  }

  // MARK: - Prayer Schedule Monitoring

  /// Registers one repeating DeviceActivity window per enabled prayer.
  /// Resolves false if iOS refused any of them.
  @objc
  func schedulePrayerShields(
    _ prayerSchedule: [[String: Any]],
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    var persisted: [String: [String: Any]] = [:]
    for prayer in prayerSchedule {
      guard let prayerId = prayer["id"] as? String,
            prayer["enabled"] as? Bool == true else {
        continue
      }
      persisted[prayerId] = [
        "time": prayer["time"] as? String ?? "",
        "duration": (prayer["duration"] as? NSNumber)?.intValue ?? 5,
        "name": prayer["name"] as? String ?? "Prayer",
      ]
    }

    let activityCenter = DeviceActivityCenter()

    // Restarting an unchanged schedule can fire the end callback for an open
    // window, so leave registrations alone when iOS already has all of them.
    let stored = sharedDefaults?.dictionary(forKey: PrayerShield.Key.schedules) ?? [:]
    let registered = Set(activityCenter.activities.map(\.rawValue))
    if NSDictionary(dictionary: stored).isEqual(to: persisted),
       registered == Set(persisted.keys.map { "prayer_\($0)" }) {
      PrayerShield.refresh()
      resolve(true)
      return
    }

    activityCenter.stopMonitoring()
    sharedDefaults?.set(persisted, forKey: PrayerShield.Key.schedules)

    var allScheduled = true
    for prayer in ScheduledPrayer.list(from: persisted) {
      let end = (prayer.hour * 60 + prayer.minute + prayer.windowMinutes) % (24 * 60)
      let schedule = DeviceActivitySchedule(
        intervalStart: DateComponents(hour: prayer.hour, minute: prayer.minute),
        intervalEnd: DateComponents(hour: end / 60, minute: end % 60),
        repeats: true
      )
      do {
        try activityCenter.startMonitoring(
          DeviceActivityName("prayer_\(prayer.id)"), during: schedule)
      } catch {
        allScheduled = false
        NSLog("❌ Failed to schedule prayer shield \(prayer.id): \(error.localizedDescription)")
      }
    }

    // A window may already be open, or the edit may have removed the one that
    // was blocking.
    PrayerShield.refresh()
    resolve(allScheduled)
  }

  @objc
  func stopAllPrayerMonitoring(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DeviceActivityCenter().stopMonitoring()
    sharedDefaults?.removeObject(forKey: PrayerShield.Key.schedules)
    PrayerShield.clear()
    resolve(true)
  }

  // MARK: - Helpers

  /// Walks to the view controller actually on screen, since React Native's
  /// root controller may already be presenting a modal.
  private static func topViewController() -> UIViewController? {
    let scene = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .first { $0.activationState == .foregroundActive }
      ?? UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first

    guard var top = scene?.windows.first(where: { $0.isKeyWindow })?.rootViewController
            ?? scene?.windows.first?.rootViewController else {
      return nil
    }

    while let presented = top.presentedViewController {
      top = presented
    }
    return top
  }

  // MARK: - React Native Bridge

  @objc
  static func requiresMainQueueSetup() -> Bool {
    return true
  }
}
