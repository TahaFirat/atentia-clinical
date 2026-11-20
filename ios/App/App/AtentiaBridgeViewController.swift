import UIKit
import Capacitor

@objc(AtentiaBridgeViewController)
final class AtentiaBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(AtentiaShieldPlugin())
    }
}
