// Migawka zapisana przez aplikację (src/lib/widgetBridge.ts) w App Group: klucz "bz.widgets".
// Dwa warianty: `home` (pełny) i `lock` (bez prywatnych treści, jeśli użytkownik tak ustawił).
import Foundation
import UIKit

let appGroup = "group.app.bezsciemy.shared"

struct MoodSnap: Codable { let expression: String; let active: Bool; let message: String? }
struct Names: Codable { let me: String; let partner: String? }
struct Counter: Codable { let start: String?; let mode: String }
struct Moods: Codable { let me: MoodSnap?; let partner: MoodSnap? }
struct Question: Codable { let q: String?; let state: String; let partner_answered: Bool }
struct Heart: Codable { let kind: String; let at: String }
struct Countdown: Codable { let title: String; let day: String }
struct Streak: Codable { let current: Int; let best: Int }
struct Photo: Codable { let url: String?; let title: String }
struct Note: Codable { let text: String }
struct Level: Codable { let level: Int }
struct Battery: Codable { let me: Level?; let partner: Level? }
struct Distance: Codable { let km: String }
struct MemoryLine: Codable { let title: String; let year: Int }
struct Stroke: Codable { let pts: [Double]; let c: String?; let w: Double? }
struct ThoughtLast: Codable { let tier: String; let delta_ms: Int; let at: String }
/// Tylko własny stan oczekiwania — nigdy oczekujący gest drugiej osoby.
struct ThoughtSnap: Codable { let waiting: Bool; let last: ThoughtLast? }
struct PlantSnap: Codable { let id: String; let species: String; let name: String?; let stage: Int; let stage_name: String; let progress: Double; let needs_water: Bool; let bloom: Bool }
struct GardenSnap: Codable { let water: Int; let water_cap: Int; let plants: [PlantSnap]; let bloom: Int }
struct TreeSnap: Codable { let stage: String; let stage_idx: Int; let days: Int }
struct GardenPetSnap: Codable { let name: String; let species: String }
struct PetSnap: Codable { let name: String; let species: String; let stage: String; let mood: String; let asleep: Bool; let night: Bool }

struct Snapshot: Codable {
  let premium: Bool
  let names: Names
  let counter: Counter
  let mood: Moods
  let question: Question
  let heart: Heart?
  let countdown: Countdown?
  let streak: Streak
  let photo: Photo?
  let note: Note?
  let battery: Battery
  let distance: Distance?
  let memories: [MemoryLine]
  let drawing: [Stroke]?
  // nowe funkcje — opcjonalne, żeby starsza migawka w App Group wciąż się dekodowała
  let thought: ThoughtSnap?
  let garden: GardenSnap?
  let tree: TreeSnap?
  let garden_pet: GardenPetSnap?
  let pet: PetSnap?
  let valid_until: String?
}

struct Design: Codable { let id: String; let kind: String; let config: [String: AnyCodable]? }
struct Stored: Codable { let home: Snapshot; let lock: Snapshot; let designs: [Design]; let saved_at: String }

/// Minimalny typ do odczytu dowolnych wartości konfiguracji (bg, size, names).
struct AnyCodable: Codable {
  let value: Any
  init(from d: Decoder) throws {
    let c = try d.singleValueContainer()
    if let b = try? c.decode(Bool.self) { value = b } else if let s = try? c.decode(String.self) { value = s } else if let n = try? c.decode(Double.self) { value = n } else { value = NSNull() }
  }
  func encode(to e: Encoder) throws {
    var c = e.singleValueContainer()
    if let b = value as? Bool { try c.encode(b) } else if let s = value as? String { try c.encode(s) } else if let n = value as? Double { try c.encode(n) } else { try c.encodeNil() }
  }
}

enum Store {
  static func load() -> Stored? {
    guard let raw = UserDefaults(suiteName: appGroup)?.string(forKey: "bz.widgets"), let data = raw.data(using: .utf8) else { return nil }
    // km bywa liczbą albo "<2" — normalizujemy do tekstu przed dekodowaniem
    guard var obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
    for k in ["home", "lock"] {
      if var s = obj[k] as? [String: Any], var d = s["distance"] as? [String: Any], let km = d["km"] {
        d["km"] = "\(km)"; s["distance"] = d; obj[k] = s
      }
    }
    guard let fixed = try? JSONSerialization.data(withJSONObject: obj) else { return nil }
    return try? JSONDecoder().decode(Stored.self, from: fixed)
  }

  /// PNG zwierzaka zapisany przez aplikację (BezSciemyWidgets.setImage) w kontenerze App Group.
  static func image(_ name: String) -> UIImage? {
    guard let dir = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup) else { return nil }
    return UIImage(contentsOfFile: dir.appendingPathComponent("\(name).png").path)
  }

  static func design(kind: String) -> (bg: String, names: Bool) {
    let d = load()?.designs.first { $0.kind == kind }
    return ((d?.config?["bg"]?.value as? String) ?? "cream", (d?.config?["names"]?.value as? Bool) ?? true)
  }
}

func daysSince(_ iso: String?, now: Date = Date()) -> Int? {
  guard let iso else { return nil }
  let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.timeZone = .current
  guard let d = f.date(from: iso) else { return nil }
  return max(0, Calendar.current.dateComponents([.day], from: Calendar.current.startOfDay(for: d), to: Calendar.current.startOfDay(for: now)).day ?? 0)
}
