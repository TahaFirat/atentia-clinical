import Foundation
import UIKit
import ManagedSettings
import ManagedSettingsUI

final class ShieldConfigurationExtension: ShieldConfigurationDataSource {
    private static let surfaceColor = UIColor(red: 11.0 / 255.0, green: 18.0 / 255.0, blue: 32.0 / 255.0, alpha: 1.0)
    private static let primaryTextColor = UIColor(red: 248.0 / 255.0, green: 250.0 / 255.0, blue: 252.0 / 255.0, alpha: 1.0)
    private static let secondaryTextColor = UIColor(red: 148.0 / 255.0, green: 163.0 / 255.0, blue: 184.0 / 255.0, alpha: 1.0)
    private static let sapphireButtonColor = UIColor(red: 37.0 / 255.0, green: 99.0 / 255.0, blue: 235.0 / 255.0, alpha: 1.0)
    private static let sapphireAccentColor = UIColor(red: 59.0 / 255.0, green: 130.0 / 255.0, blue: 246.0 / 255.0, alpha: 1.0)

    override func configuration(shielding application: Application) -> ShieldConfiguration {
        let appName = application.localizedDisplayName
        return makeClinicalShieldConfiguration(targetName: appName, categoryName: nil)
    }

    override func configuration(
        shielding application: Application,
        in category: ActivityCategory
    ) -> ShieldConfiguration {
        let appName = application.localizedDisplayName
        let categoryName = category.localizedDisplayName
        return makeClinicalShieldConfiguration(targetName: appName, categoryName: categoryName)
    }

    override func configuration(shielding webDomain: WebDomain) -> ShieldConfiguration {
        let domainName = webDomain.domain
        return makeClinicalShieldConfiguration(targetName: domainName, categoryName: nil)
    }

    override func configuration(
        shielding webDomain: WebDomain,
        in category: ActivityCategory
    ) -> ShieldConfiguration {
        let domainName = webDomain.domain
        let categoryName = category.localizedDisplayName
        return makeClinicalShieldConfiguration(targetName: domainName, categoryName: categoryName)
    }

    private func makeClinicalShieldConfiguration(
        targetName: String?,
        categoryName: String?
    ) -> ShieldConfiguration {
        let isTurkish = Locale.preferredLanguages.first?.lowercased().hasPrefix("tr") == true
        let activeLabel = AtentiaSharedStore.currentActiveLabel()

        let titleText = isTurkish
            ? "Atentia Odak Kalkanı"
            : "Atentia Focus Shield"

        let subject: String
        if let target = targetName?.trimmingCharacters(in: .whitespacesAndNewlines), !target.isEmpty {
            subject = target
        } else if let category = categoryName?.trimmingCharacters(in: .whitespacesAndNewlines), !category.isEmpty {
            subject = category
        } else {
            subject = isTurkish ? "Bu uygulama" : "This app"
        }

        let subtitleText: String
        if isTurkish {
            let protocolPart = activeLabel ?? "klinik odak oturumunuz"
            subtitleText = "\(subject), \(protocolPart) süresince duraklatıldı. Dikkat bütünlüğünüz korunuyor."
        } else {
            let protocolPart = activeLabel ?? "active clinical focus session"
            subtitleText = "\(subject) is paused during your \(protocolPart). Your attention protocol remains active."
        }

        let buttonText = isTurkish ? "Odağa Dön" : "Return to Focus"

        let symbolConfig = UIImage.SymbolConfiguration(pointSize: 44, weight: .semibold)
        let iconImage = UIImage(systemName: "checkmark.shield.fill", withConfiguration: symbolConfig)?
            .withTintColor(Self.sapphireAccentColor, renderingMode: .alwaysOriginal)

        return ShieldConfiguration(
            backgroundBlurStyle: .systemThickMaterialDark,
            backgroundColor: Self.surfaceColor,
            icon: iconImage,
            title: ShieldConfiguration.Label(text: titleText, color: Self.primaryTextColor),
            subtitle: ShieldConfiguration.Label(text: subtitleText, color: Self.secondaryTextColor),
            primaryButtonLabel: ShieldConfiguration.Label(text: buttonText, color: .white),
            primaryButtonBackgroundColor: Self.sapphireButtonColor,
            secondaryButtonLabel: nil
        )
    }
}
