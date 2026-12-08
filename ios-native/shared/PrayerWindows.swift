import Foundation

/// The rules for when a prayer blocks apps. Foundation only, so the same file
/// compiles into the app, its extensions and the macOS test runner.

struct ScheduledPrayer {
  /// DeviceActivity rejects shorter intervals, so an unprayed prayer holds the
  /// block at least this long.
  static let minimumWindowMinutes = 15

  let id: String
  let name: String
  let hour: Int
  let minute: Int
  let duration: Int

  init?(id: String, name: String, time: String, duration: Int) {
    let parts = time.split(separator: ":")
    guard parts.count == 2,
          let hour = Int(parts[0]), (0..<24).contains(hour),
          let minute = Int(parts[1]), (0..<60).contains(minute),
          duration > 0 else {
      return nil
    }
    self.id = id
    self.name = name
    self.hour = hour
    self.minute = minute
    self.duration = duration
  }

  var windowMinutes: Int { max(duration, Self.minimumWindowMinutes) }

  static func list(from stored: [String: [String: Any]]) -> [ScheduledPrayer] {
    stored.compactMap { id, entry in
      guard let time = entry["time"] as? String,
            let duration = (entry["duration"] as? NSNumber)?.intValue else {
        return nil
      }
      return ScheduledPrayer(
        id: id, name: entry["name"] as? String ?? "Prayer", time: time, duration: duration)
    }
  }
}

struct ActivePrayerWindow {
  let prayer: ScheduledPrayer
  let start: Date
}

enum PrayerWindows {
  /// iOS may deliver an interval callback a little before the nominal minute.
  static let earlyTolerance: TimeInterval = 60

  /// Windows that are open at `now` and have not been prayed, earliest first.
  static func active(
    _ prayers: [ScheduledPrayer],
    completions: [String: Date],
    now: Date,
    calendar: Calendar = .current
  ) -> [ActivePrayerWindow] {
    prayers.compactMap { prayer -> ActivePrayerWindow? in
      // Yesterday covers windows that cross midnight; tomorrow covers an early
      // callback for a window that starts just after it.
      for dayOffset in [-1, 0, 1] {
        guard let day = calendar.date(byAdding: .day, value: dayOffset, to: now),
              let start = calendar.date(
                bySettingHour: prayer.hour, minute: prayer.minute, second: 0, of: day) else {
          continue
        }
        let opens = start.addingTimeInterval(-earlyTolerance)
        let closes = start.addingTimeInterval(TimeInterval(prayer.windowMinutes * 60))
        guard now >= opens, now < closes else { continue }

        if let completed = completions[prayer.id], completed >= opens { return nil }
        return ActivePrayerWindow(prayer: prayer, start: start)
      }
      return nil
    }
    .sorted { $0.start < $1.start }
  }
}
