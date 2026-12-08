import Foundation
import FamilyControls
import ManagedSettings

/// App Group state shared by the app and its extensions, and the one place that
/// decides whether apps are blocked right now.
enum PrayerShield {

  static let appGroup = "group.com.sacred.app"

  enum Key {
    static let selection = "blocked_app_selection"
    static let schedules = "prayer_schedules"
    static let completions = "prayer_completions"
  }

  static var defaults: UserDefaults? { UserDefaults(suiteName: appGroup) }

  static func activeWindows(now: Date = Date()) -> [ActivePrayerWindow] {
    let stored = defaults?.dictionary(forKey: Key.schedules) as? [String: [String: Any]] ?? [:]
    let completed = defaults?.dictionary(forKey: Key.completions) as? [String: Double] ?? [:]
    return PrayerWindows.active(
      ScheduledPrayer.list(from: stored),
      completions: completed.mapValues { Date(timeIntervalSince1970: $0) },
      now: now)
  }

  static func markCompleted(_ prayerId: String) {
    var completed = defaults?.dictionary(forKey: Key.completions) as? [String: Double] ?? [:]
    completed[prayerId] = Date().timeIntervalSince1970
    defaults?.set(completed, forKey: Key.completions)
  }

  /// Blocks while any unprayed window is open and unblocks otherwise.
  /// `ending` names a window iOS has just closed, which may still look open if
  /// the callback arrived early.
  static func refresh(ending: String? = nil) {
    if activeWindows().contains(where: { $0.prayer.id != ending }) {
      apply()
    } else {
      clear()
    }
  }

  /// Blocks the user's picked apps, categories and sites; everything when
  /// nothing has been picked, so a prayer window is never silently a no-op.
  static func apply() {
    let store = ManagedSettingsStore()
    guard let data = defaults?.data(forKey: Key.selection),
          let selection = try? JSONDecoder().decode(FamilyActivitySelection.self, from: data),
          !selection.applicationTokens.isEmpty
            || !selection.categoryTokens.isEmpty
            || !selection.webDomainTokens.isEmpty else {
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
  }

  static func clear() {
    let store = ManagedSettingsStore()
    store.shield.applications = nil
    store.shield.applicationCategories = nil
    store.shield.webDomains = nil
    store.shield.webDomainCategories = nil
  }
}
