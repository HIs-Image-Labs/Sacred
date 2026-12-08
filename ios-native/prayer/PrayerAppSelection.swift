import Foundation
import FamilyControls
import ManagedSettings
import SwiftUI

/// Persistence for the user's chosen apps, categories and websites.
///
/// FamilyControls never exposes bundle identifiers: the picker hands back
/// opaque `ApplicationToken`s that are only meaningful to this app and its
/// extensions. That rules out storing a list of app names (the old hardcoded
/// "instagram" / "tiktok" ids could never shield anything). Instead the whole
/// `FamilyActivitySelection` is encoded into the shared App Group so the
/// DeviceActivity and Shield extensions can read the same selection.
enum PrayerAppSelection {

  static let appGroup = PrayerShield.appGroup

  /// Encoded `FamilyActivitySelection`. Also read by the extensions.
  static let storageKey = PrayerShield.Key.selection

  private static var defaults: UserDefaults? {
    UserDefaults(suiteName: appGroup)
  }

  /// The stored selection, or nil when the user has not chosen anything yet.
  static func load() -> FamilyActivitySelection? {
    guard let data = defaults?.data(forKey: storageKey) else {
      return nil
    }

    do {
      return try JSONDecoder().decode(FamilyActivitySelection.self, from: data)
    } catch {
      // Tokens are tied to the installing device and Apple Account. A decode
      // failure means the stored blob is unusable, so drop it rather than
      // leaving the user with a selection that silently shields nothing.
      NSLog("⚠️ Discarding unreadable app selection: \(error.localizedDescription)")
      defaults?.removeObject(forKey: storageKey)
      return nil
    }
  }

  @discardableResult
  static func save(_ selection: FamilyActivitySelection) -> Bool {
    do {
      let data = try JSONEncoder().encode(selection)
      defaults?.set(data, forKey: storageKey)
      return true
    } catch {
      NSLog("❌ Could not store app selection: \(error.localizedDescription)")
      return false
    }
  }

  static func clear() {
    defaults?.removeObject(forKey: storageKey)
  }

  /// Bridge-safe description of the selection, for display in the JS layer.
  /// Token values themselves are deliberately not exposed — they are opaque
  /// and meaningless outside the FamilyControls sandbox.
  static func summary(for selection: FamilyActivitySelection?) -> [String: Any] {
    guard let selection else {
      return [
        "applicationCount": 0,
        "categoryCount": 0,
        "webDomainCount": 0,
        "hasSelection": false,
      ]
    }

    let appCount = selection.applicationTokens.count
    let categoryCount = selection.categoryTokens.count
    let webCount = selection.webDomainTokens.count

    return [
      "applicationCount": appCount,
      "categoryCount": categoryCount,
      "webDomainCount": webCount,
      "hasSelection": appCount + categoryCount + webCount > 0,
    ]
  }
}

// MARK: - Picker

/// Wraps Apple's `FamilyActivityPicker`, which is SwiftUI-only and cannot be
/// reimplemented: the system renders the app list out-of-process so that an
/// app can shield other apps without ever learning what is installed.
struct AppSelectionPickerView: View {

  @State private var selection: FamilyActivitySelection
  private let onFinish: (FamilyActivitySelection?) -> Void

  init(
    initialSelection: FamilyActivitySelection,
    onFinish: @escaping (FamilyActivitySelection?) -> Void
  ) {
    _selection = State(initialValue: initialSelection)
    self.onFinish = onFinish
  }

  var body: some View {
    NavigationView {
      FamilyActivityPicker(selection: $selection)
        .navigationTitle("Apps to Pause")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
          ToolbarItem(placement: .cancellationAction) {
            Button("Cancel") { onFinish(nil) }
          }
          ToolbarItem(placement: .confirmationAction) {
            Button("Done") { onFinish(selection) }
          }
        }
    }
    .navigationViewStyle(.stack)
  }
}
