import Foundation
import ManagedSettings
import UserNotifications

/// Handles the block screen's buttons. iOS gives extensions no way to open the
/// app, so "Begin Prayer" posts a notification the user taps instead.
class ShieldActionExtension: ShieldActionDelegate {

  override func handle(action: ShieldAction, for application: ApplicationToken, completionHandler: @escaping (ShieldActionResponse) -> Void) {
    respond(to: action, completionHandler: completionHandler)
  }

  override func handle(action: ShieldAction, for webDomain: WebDomainToken, completionHandler: @escaping (ShieldActionResponse) -> Void) {
    respond(to: action, completionHandler: completionHandler)
  }

  override func handle(action: ShieldAction, for category: ActivityCategoryToken, completionHandler: @escaping (ShieldActionResponse) -> Void) {
    respond(to: action, completionHandler: completionHandler)
  }

  private func respond(to action: ShieldAction, completionHandler: @escaping (ShieldActionResponse) -> Void) {
    guard action == .primaryButtonPressed else {
      completionHandler(.close)
      return
    }

    let content = UNMutableNotificationContent()
    content.title = "Begin your prayer"
    content.body = "Tap to open Sacred and unlock your apps."
    content.sound = .default

    let request = UNNotificationRequest(
      identifier: "sacred.begin-prayer", content: content, trigger: nil)
    UNUserNotificationCenter.current().add(request) { error in
      if let error { NSLog("⚠️ Could not post the prayer notification: \(error)") }
      completionHandler(.close)
    }
  }
}
