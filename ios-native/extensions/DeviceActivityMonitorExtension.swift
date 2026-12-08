import Foundation
import DeviceActivity
import ManagedSettings

/// Runs at each prayer window's start and end, even when Sacred is closed.
class DeviceActivityMonitorExtension: DeviceActivityMonitor {

  override func intervalDidStart(for activity: DeviceActivityName) {
    super.intervalDidStart(for: activity)
    PrayerShield.refresh()
    NSLog("🛡 Prayer window started: \(activity.rawValue)")
  }

  override func intervalDidEnd(for activity: DeviceActivityName) {
    super.intervalDidEnd(for: activity)
    PrayerShield.refresh(ending: activity.rawValue.replacingOccurrences(of: "prayer_", with: ""))
    NSLog("🔓 Prayer window ended: \(activity.rawValue)")
  }
}
