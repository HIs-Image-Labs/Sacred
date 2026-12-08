import Foundation

var failures = 0

func expect(_ condition: Bool, _ name: String) {
  print(condition ? "PASS \(name)" : "FAIL \(name)")
  if !condition { failures += 1 }
}

let calendar: Calendar = {
  var value = Calendar(identifier: .gregorian)
  value.timeZone = TimeZone(identifier: "America/New_York")!
  return value
}()

func at(_ day: Int, _ hour: Int, _ minute: Int, _ second: Int = 0) -> Date {
  calendar.date(from: DateComponents(
    year: 2026, month: 12, day: day, hour: hour, minute: minute, second: second))!
}

func ids(_ windows: [ActivePrayerWindow]) -> [String] { windows.map(\.prayer.id) }

let morning = ScheduledPrayer(id: "m", name: "Morning Prayer", time: "07:00", duration: 5)!
let long = ScheduledPrayer(id: "l", name: "Long Prayer", time: "07:10", duration: 30)!
let late = ScheduledPrayer(id: "n", name: "Night Prayer", time: "23:55", duration: 5)!

func active(_ prayers: [ScheduledPrayer], _ now: Date, completed: [String: Date] = [:]) -> [String] {
  ids(PrayerWindows.active(prayers, completions: completed, now: now, calendar: calendar))
}

@main
struct Tests {
  static func main() {
    expect(active([morning], at(7, 6, 58)) == [], "not active before the start time")
    expect(active([morning], at(7, 6, 59, 30)) == ["m"], "tolerates a callback that fires slightly early")
    expect(active([morning], at(7, 7, 0)) == ["m"], "active at the start time")
    expect(active([morning], at(7, 7, 14)) == ["m"], "short prayers hold the 15 minute minimum")
    expect(active([morning], at(7, 7, 15)) == [], "releases when the window ends")
    expect(active([long], at(7, 7, 39)) == ["l"], "long prayers hold their own length")
    expect(active([late], at(8, 0, 5)) == ["n"], "window crossing midnight stays active")
    expect(active([morning], at(7, 7, 3), completed: ["m": at(7, 7, 2)]) == [],
           "a prayed window does not block again")
    expect(active([morning], at(8, 7, 3), completed: ["m": at(7, 7, 2)]) == ["m"],
           "yesterday's prayer does not unlock today")
    expect(active([morning, long], at(7, 7, 12), completed: ["m": at(7, 7, 11)]) == ["l"],
           "an overlapping prayer keeps blocking")
    expect(ScheduledPrayer(id: "x", name: "x", time: "25:00", duration: 5) == nil,
           "rejects an impossible time")
    expect(ScheduledPrayer(id: "x", name: "x", time: "07:00", duration: 0) == nil,
           "rejects a zero duration")
    let stored: [String: [String: Any]] = ["m": ["time": "07:00", "duration": 5, "name": "Morning Prayer"]]
    expect(ScheduledPrayer.list(from: stored).first?.name == "Morning Prayer",
           "reads the stored schedule")
    exit(failures == 0 ? 0 : 1)
  }
}
