import Foundation
import FamilyControls
import ManagedSettings
import DeviceActivity
import SwiftUI
import UIKit
import React

@objc(PrayerScreenTimeManager)
class PrayerScreenTimeManager: NSObject {

  private let store = ManagedSettingsStore()
  private let center = AuthorizationCenter.shared
  private let sharedDefaults = UserDefaults(suiteName: "group.com.sacred.app")

  // App Group keys shared with the DeviceActivityMonitor / Shield extensions.
  private enum Key {
    static let prayerActive = "prayerActive"
    static let prayerSessionActive = "prayer_session_active"
    static let activeShields = "active_shields"
    static let schedules = "prayer_schedules"
    static let currentActivity = "currentActivity"
    static let prayerStartTime = "prayerStartTime"
  }

  // Shields are considered stale after this long without an explicit removal,
  // so a crashed or force-quit app can never leave a device permanently shielded.
  private let fallbackShieldTTL: TimeInterval = 60 * 60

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
        if self.sharedDefaults?.bool(forKey: Key.prayerActive) == true {
          self.applyConfiguredShield()
        }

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

    if sharedDefaults?.bool(forKey: Key.prayerActive) == true {
      applyConfiguredShield()
    }

    resolve(PrayerAppSelection.summary(for: nil))
  }

  // MARK: - Shield Management

  @objc
  func applyShield(
    _ appTokens: [String],
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    applyConfiguredShield()
    sharedDefaults?.set(true, forKey: Key.prayerActive)
    resolve(true)
  }

  /// Marks one schedule's shield as active. Several schedules can overlap, so
  /// each is tracked separately in `active_shields` and apps stay shielded until
  /// every one of them is completed or expired.
  @objc
  func setShieldActive(
    _ scheduleId: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    guard !scheduleId.isEmpty else {
      reject("INVALID_ARGUMENT", "setShieldActive requires a non-empty scheduleId", nil)
      return
    }

    var shields = activeShields()
    let now = Date().timeIntervalSince1970
    let duration = scheduledDurationMinutes(for: scheduleId)

    shields[scheduleId] = [
      "startedAt": now,
      // Grace period past the nominal end so a shield is not dropped early.
      "expiresAt": now + max(duration, 1) * 60 + 60,
      "completed": false,
    ]

    sharedDefaults?.set(shields, forKey: Key.activeShields)
    applyConfiguredShield()
    sharedDefaults?.set(true, forKey: Key.prayerActive)

    NSLog("🛡️ Shield active for schedule \(scheduleId) (\(shields.count) active)")
    resolve(true)
  }

  /// Marks one schedule's shield as completed. Apps are only actually unblocked
  /// once no other schedule still holds a live shield.
  @objc
  func removeShield(
    _ scheduleId: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    var shields = activeShields()

    if scheduleId.isEmpty {
      // No id supplied — treat as "clear everything".
      shields.removeAll()
    } else {
      shields.removeValue(forKey: scheduleId)
    }

    // Drop anything that has outlived its window as well.
    let now = Date().timeIntervalSince1970
    shields = shields.filter { _, entry in
      if (entry["completed"] as? Bool) == true { return false }
      let expiresAt = entry["expiresAt"] as? Double
        ?? ((entry["startedAt"] as? Double).map { $0 + fallbackShieldTTL } ?? 0)
      return expiresAt > now
    }

    sharedDefaults?.set(shields, forKey: Key.activeShields)

    if shields.isEmpty {
      clearAllShields()
      sharedDefaults?.set(false, forKey: Key.prayerActive)
      sharedDefaults?.set(false, forKey: Key.prayerSessionActive)
      sharedDefaults?.removeObject(forKey: Key.currentActivity)
      sharedDefaults?.removeObject(forKey: Key.prayerStartTime)
      NSLog("🔓 All prayer shields removed")
    } else {
      NSLog("🛡️ Shield kept: \(shields.count) schedule(s) still active")
    }

    resolve(true)
  }

  /// Written so ShieldConfigurationExtension can show "prayer in progress"
  /// rather than the "time to pray" prompt.
  @objc
  func setPrayerSessionActive(
    _ active: Bool,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    sharedDefaults?.set(active, forKey: Key.prayerSessionActive)
    resolve(true)
  }

  // MARK: - Prayer Schedule Monitoring

  @objc
  func schedulePrayerShields(
    _ prayerSchedule: [[String: Any]],
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    let deviceActivityCenter = DeviceActivityCenter()
    deviceActivityCenter.stopMonitoring()

    // Persist the schedule so setShieldActive can look up each prayer's
    // duration, and so the extensions can read it without a bridge round-trip.
    var persisted: [String: [String: Any]] = [:]
    var scheduledCount = 0

    for prayer in prayerSchedule {
      guard let prayerId = prayer["id"] as? String,
            let timeString = prayer["time"] as? String,
            let enabled = prayer["enabled"] as? Bool,
            enabled else {
        continue
      }

      // RN bridges JS numbers as NSNumber, which may arrive as Int or Double.
      let duration = (prayer["duration"] as? NSNumber)?.intValue ?? 5
      guard duration > 0 else { continue }

      let components = timeString.split(separator: ":")
      guard components.count == 2,
            let hour = Int(components[0]),
            let minute = Int(components[1]),
            (0..<24).contains(hour),
            (0..<60).contains(minute) else {
        NSLog("⚠️ Skipping prayer \(prayerId): unparseable time '\(timeString)'")
        continue
      }

      persisted[prayerId] = [
        "time": timeString,
        "duration": duration,
        "name": (prayer["name"] as? String) ?? "Prayer",
      ]

      // DeviceActivitySchedule requires at least a 15-minute window, so short
      // prayers are monitored over a 15-minute interval; the shield itself is
      // lifted by the JS layer when the session completes.
      let effectiveDuration = max(duration, 15)
      let endTotalMinutes = (hour * 60 + minute + effectiveDuration) % (24 * 60)

      let schedule = DeviceActivitySchedule(
        intervalStart: DateComponents(hour: hour, minute: minute),
        intervalEnd: DateComponents(hour: endTotalMinutes / 60, minute: endTotalMinutes % 60),
        repeats: true
      )

      let activityName = DeviceActivityName("prayer_\(prayerId)")

      do {
        try deviceActivityCenter.startMonitoring(activityName, during: schedule)
        scheduledCount += 1
        NSLog("✅ Scheduled prayer shield: \(prayerId) at \(timeString) for \(duration)min")
      } catch {
        NSLog("❌ Failed to schedule prayer shield \(prayerId): \(error.localizedDescription)")
      }
    }

    sharedDefaults?.set(persisted, forKey: Key.schedules)
    NSLog("📅 Prayer shield scheduling complete: \(scheduledCount)/\(prayerSchedule.count)")
    resolve(true)
  }

  @objc
  func stopAllPrayerMonitoring(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DeviceActivityCenter().stopMonitoring()
    clearAllShields()
    sharedDefaults?.removeObject(forKey: Key.activeShields)
    sharedDefaults?.set(false, forKey: Key.prayerActive)
    sharedDefaults?.set(false, forKey: Key.prayerSessionActive)
    sharedDefaults?.removeObject(forKey: Key.currentActivity)
    sharedDefaults?.removeObject(forKey: Key.prayerStartTime)
    resolve(true)
  }

  // MARK: - Helpers

  /// Shields exactly what the user picked in the system app picker.
  ///
  /// With no selection stored this falls back to shielding everything, which
  /// is the behaviour the app shipped with — a prayer window that blocks
  /// nothing would be worse than one that blocks too much.
  private func applyConfiguredShield() {
    guard let selection = PrayerAppSelection.load(),
          !selection.applicationTokens.isEmpty
            || !selection.categoryTokens.isEmpty
            || !selection.webDomainTokens.isEmpty else {
      NSLog("🛡️ No app selection stored — shielding all apps")
      store.shield.applications = nil
      store.shield.applicationCategories = .all()
      store.shield.webDomains = nil
      store.shield.webDomainCategories = .all()
      return
    }

    store.shield.applications =
      selection.applicationTokens.isEmpty ? nil : selection.applicationTokens
    store.shield.applicationCategories =
      selection.categoryTokens.isEmpty ? nil : .specific(selection.categoryTokens)
    store.shield.webDomains =
      selection.webDomainTokens.isEmpty ? nil : selection.webDomainTokens
    store.shield.webDomainCategories = nil

    NSLog(
      "🛡️ Shield applied to \(selection.applicationTokens.count) app(s), "
        + "\(selection.categoryTokens.count) category(ies), "
        + "\(selection.webDomainTokens.count) site(s)"
    )
  }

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

  private func clearAllShields() {
    store.shield.applications = nil
    store.shield.applicationCategories = nil
    store.shield.webDomains = nil
    store.shield.webDomainCategories = nil
  }

  private func activeShields() -> [String: [String: Any]] {
    sharedDefaults?.dictionary(forKey: Key.activeShields) as? [String: [String: Any]] ?? [:]
  }

  private func scheduledDurationMinutes(for scheduleId: String) -> Double {
    let schedules = sharedDefaults?.dictionary(forKey: Key.schedules) as? [String: [String: Any]]
    let duration = (schedules?[scheduleId]?["duration"] as? NSNumber)?.doubleValue
    return duration ?? 5
  }

  // MARK: - React Native Bridge

  @objc
  static func requiresMainQueueSetup() -> Bool {
    return true
  }
}
