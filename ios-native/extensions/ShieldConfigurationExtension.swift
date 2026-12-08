import ManagedSettings
import ManagedSettingsUI
import UIKit

/// The screen iOS shows over a blocked app.
class ShieldConfigurationExtension: ShieldConfigurationDataSource {

  override func configuration(shielding application: Application) -> ShieldConfiguration {
    shield()
  }

  override func configuration(shielding webDomain: WebDomain) -> ShieldConfiguration {
    shield()
  }

  override func configuration(shielding application: Application, in category: ActivityCategory) -> ShieldConfiguration {
    shield()
  }

  override func configuration(shielding webDomain: WebDomain, in category: ActivityCategory) -> ShieldConfiguration {
    shield()
  }

  private func shield() -> ShieldConfiguration {
    ShieldConfiguration(
      backgroundBlurStyle: .systemThickMaterial,
      backgroundColor: UIColor(red: 0.04, green: 0.30, blue: 0.27, alpha: 0.95),
      icon: UIImage(systemName: "moon.stars.fill"),
      title: ShieldConfiguration.Label(
        text: PrayerShield.activeWindows().first?.prayer.name ?? "Prayer Time",
        color: .white),
      subtitle: ShieldConfiguration.Label(
        text: "Pray in Sacred to unlock. Tap Begin Prayer, then the notification.",
        color: UIColor.white.withAlphaComponent(0.8)),
      primaryButtonLabel: ShieldConfiguration.Label(text: "Begin Prayer", color: .white),
      primaryButtonBackgroundColor: UIColor(red: 0.10, green: 0.61, blue: 0.56, alpha: 1.0),
      secondaryButtonLabel: ShieldConfiguration.Label(
        text: "Not Now", color: UIColor.white.withAlphaComponent(0.7))
    )
  }
}
