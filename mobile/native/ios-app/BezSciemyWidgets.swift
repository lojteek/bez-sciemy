// Moduł natywny aplikacji (nie rozszerzenia): zapis migawki do App Group i przeładowanie widżetów.
// Wywoływany z src/lib/widgetBridge.ts jako NativeModules.BezSciemyWidgets.
import Foundation
import WidgetKit

@objc(BezSciemyWidgets)
class BezSciemyWidgets: NSObject {
  @objc static func requiresMainQueueSetup() -> Bool { false }

  @objc func setSnapshot(_ json: String, resolver resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
    guard let d = UserDefaults(suiteName: "group.app.bezsciemy.shared") else { reject("no_group", "App Group unavailable", nil); return }
    d.set(json, forKey: "bz.widgets")
    resolve(nil)
  }

  @objc func reload(_ resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
    WidgetCenter.shared.reloadAllTimelines()
    resolve(nil)
  }
}
