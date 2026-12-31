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

  @objc func setImage(_ name: String, base64: String, resolver resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
    // tylko znane nazwy — bez ścieżek z zewnątrz
    guard ["pet_plain", "pet_room", "pet_garden"].contains(name), let data = Data(base64Encoded: base64),
          let dir = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.app.bezsciemy.shared") else { reject("bad_image", "invalid image", nil); return }
    do { try data.write(to: dir.appendingPathComponent("\(name).png"), options: .atomic); resolve(nil) } catch { reject("write", error.localizedDescription, error) }
  }

  @objc func reload(_ resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
    WidgetCenter.shared.reloadAllTimelines()
    resolve(nil)
  }
}
