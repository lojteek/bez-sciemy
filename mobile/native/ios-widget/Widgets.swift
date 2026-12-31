// 18 widżetów Bez Ściemy. Dostępność rozmiarów: docs/WIDGETS.md (macierz zgodna z backend/app/routers/widgets.py KINDS).
// Odświeżanie: aplikacja zapisuje migawkę i woła WidgetCenter.reloadAllTimelines(); oś czasu prosi o kolejną po 30 min.
import SwiftUI
import WidgetKit

struct Entry: TimelineEntry {
  let date: Date
  let data: Snapshot?
  let isLock: Bool
}

struct Provider: TimelineProvider {
  func placeholder(in context: Context) -> Entry { Entry(date: Date(), data: nil, isLock: false) }
  func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) { completion(entry(context)) }
  func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
    let e = entry(context)
    completion(Timeline(entries: [e], policy: .after(Date().addingTimeInterval(30 * 60))))
  }
  private func entry(_ c: Context) -> Entry {
    let lock = [.accessoryCircular, .accessoryRectangular, .accessoryInline].contains(c.family)
    let s = Store.load()
    // na ekranie blokady zawsze wariant `lock` (bez prywatnych treści, gdy włączono ukrywanie)
    return Entry(date: Date(), data: lock ? s?.lock : s?.home, isLock: lock)
  }
}

enum Kind: String, CaseIterable {
  case counter, mood, question, heart, countdown, streak, photo, note, battery, eyes, distance, memories, drawing
  case thought, garden, plant, tree, garden_pet
  case pet, pet_mood, pet_room, pet_names
  var free: Bool { [.counter, .mood, .question, .thought, .garden, .plant, .tree, .garden_pet, .pet, .pet_mood].contains(self) }
  var families: [WidgetFamily] {
    switch self {
    case .counter, .mood, .countdown: return [.systemSmall, .systemMedium, .accessoryRectangular, .accessoryCircular]
    case .question: return [.systemMedium, .systemLarge]
    case .heart, .streak, .battery, .distance: return [.systemSmall, .accessoryCircular, .accessoryRectangular]
    case .photo, .drawing: return [.systemSmall, .systemMedium, .systemLarge]
    case .note, .eyes: return [.systemSmall, .systemMedium]
    case .memories: return [.systemMedium, .systemLarge]
    case .thought, .plant: return [.systemSmall, .accessoryCircular, .accessoryRectangular]
    case .garden: return [.systemMedium, .systemLarge]
    case .tree, .garden_pet, .pet, .pet_names: return [.systemSmall, .systemMedium]
    case .pet_mood: return [.systemSmall, .accessoryRectangular]
    case .pet_room: return [.systemMedium, .systemLarge]
    }
  }
  /// Głębokie linki — trasy expo-router (src/app).
  var link: URL {
    let path: String
    switch self {
    case .counter, .battery: path = "today"
    case .mood: path = "mood"
    case .question: path = "daily/question"
    case .heart: path = "react"
    case .countdown: path = "us/calendar"
    case .streak: path = "us/stats"
    case .photo, .memories: path = "us/timeline"
    case .note: path = "us/letters?tab=note"
    case .eyes: path = "us/eyes"
    case .distance: path = "us/distance"
    case .drawing: path = "us/canvas"
    // tap=1 / water=1: aplikacja po otwarciu sama wykonuje gest (bez tokenu w rozszerzeniu widżetu)
    case .thought: path = "thought?tap=1"
    case .plant: path = "us/garden?water=1"
    case .garden: path = "us/garden"
    case .garden_pet: path = "us/pet?room=garden"
    case .pet, .pet_mood, .pet_names: path = "us/pet"
    case .pet_room: path = "us/pet?room=living"
    case .tree: path = "us/tree"
    }
    return URL(string: "bezsciemy:///\(path)")!
  }
  var title: String { NSLocalizedString("widget.\(rawValue)", comment: "") }
}

struct KindView: View {
  let kind: Kind
  let e: Entry
  @Environment(\.widgetFamily) var family

  var body: some View {
    let d = Store.design(kind: kind.rawValue)
    let fg = e.isLock ? Color.primary : BZ.fg(d.bg)
    Group {
      if let s = e.data {
        if !kind.free && !s.premium {
          Label(NSLocalizedString("widgets.premium_kind", comment: ""), systemImage: "lock.fill").font(BZ.body(13)).foregroundStyle(fg)
        } else {
          content(s, fg: fg, names: d.names)
        }
      } else {
        Text(NSLocalizedString("widget.open_app", comment: "")).font(BZ.body(13)).foregroundStyle(fg)
      }
    }
    .widgetURL(kind.link)
    .containerBackground(for: .widget) { e.isLock ? Color.clear : BZ.bg(d.bg) }
  }

  @ViewBuilder func content(_ s: Snapshot, fg: Color, names: Bool) -> some View {
    let small = family == .systemSmall || e.isLock
    switch kind {
    case .counter:
      HStack {
        VStack(alignment: .leading, spacing: 2) {
          Text(daysSince(s.counter.start).map { "\($0) " + NSLocalizedString("widget.days", comment: "") } ?? "—").font(BZ.display(small ? 24 : 36)).minimumScaleFactor(0.6)
          if names && !e.isLock { Text([s.names.me, s.names.partner].compactMap { $0 }.joined(separator: " · ")).font(BZ.body(13)) }
        }
        if family == .systemMedium { Spacer(); DrawnEyes(color: fg).frame(width: 110, height: 60) }
      }.foregroundStyle(fg)
    case .mood:
      HStack(spacing: 8) {
        DrawnEyes(color: fg, sleepy: !(s.mood.partner?.active ?? false)).frame(width: small ? 56 : 90, height: small ? 32 : 50)
        VStack(alignment: .leading) {
          if names, let p = s.names.partner, !e.isLock { Text(p).font(BZ.body(12)) }
          Text(s.mood.partner?.active == true ? NSLocalizedString("mood.\(s.mood.partner!.expression)", comment: "") : NSLocalizedString("widget.no_mood", comment: "")).font(BZ.display(15))
        }
      }.foregroundStyle(fg)
    case .question:
      VStack(alignment: .leading, spacing: 6) {
        Text(NSLocalizedString("today.question_kicker", comment: "").uppercased()).font(BZ.body(11)).tracking(1.5)
        // tylko pytanie i stan — nigdy treść odpowiedzi drugiej osoby
        Text(s.question.q ?? NSLocalizedString("widget.private_hidden", comment: "")).font(BZ.display(17)).lineLimit(family == .systemLarge ? 6 : 3)
        if s.question.partner_answered { Text(NSLocalizedString("widget.partner_answered", comment: "")).font(BZ.body(12)) }
      }.foregroundStyle(fg)
    case .heart:
      VStack { Image(systemName: "heart").font(.system(size: small ? 30 : 44, weight: .bold)).foregroundStyle(e.isLock ? fg : BZ.tomato) }
        .accessibilityLabel(NSLocalizedString("widget.tap_heart", comment: ""))
    case .countdown:
      if let c = s.countdown {
        VStack(alignment: .leading) {
          Text("\(max(0, -(daysSince(c.day) ?? 0)))").font(BZ.display(small ? 26 : 38))
          Text(c.title).font(BZ.body(12)).lineLimit(1)
        }.foregroundStyle(fg)
      } else { Text(NSLocalizedString("cal.none", comment: "")).font(BZ.body(12)).foregroundStyle(fg) }
    case .streak:
      HStack { Image(systemName: "flame"); Text("\(s.streak.current)").font(BZ.display(small ? 26 : 36)) }.foregroundStyle(fg)
    case .photo:
      if let p = s.photo, let u = p.url, let url = URL(string: u), let data = try? Data(contentsOf: url), let img = UIImage(data: data) {
        // obraz pobierany przy budowaniu osi czasu (podpisany URL z krótką ważnością)
        Image(uiImage: img).resizable().scaledToFill().accessibilityLabel(p.title)
      } else { Text(NSLocalizedString("widget.no_photo", comment: "")).font(BZ.body(12)).foregroundStyle(fg) }
    case .note:
      Text(s.note.map { "„\($0.text)”" } ?? NSLocalizedString("widget.no_note", comment: "")).font(BZ.display(15)).lineLimit(4).foregroundStyle(fg)
    case .battery:
      VStack(alignment: .leading) {
        Text(NSLocalizedString("widget.battery", comment: "")).font(BZ.body(11))
        Gauge(value: Double(s.battery.partner?.level ?? 0), in: 0...100) { EmptyView() }.gaugeStyle(.linearCapacity).tint(e.isLock ? fg : BZ.tomato)
        Text(s.battery.partner.map { "\($0.level)%" } ?? "—").font(BZ.display(18))
      }.foregroundStyle(fg)
    case .eyes:
      HStack { DrawnEyes(color: fg, look: 0.5); if family == .systemMedium { DrawnEyes(color: fg, look: -0.5) } }
    case .distance:
      VStack(alignment: .leading) {
        Text(s.distance.map { $0.km == "<2" ? NSLocalizedString("distance.close", comment: "") : "\($0.km) km" } ?? "—").font(BZ.display(small ? 22 : 32)).minimumScaleFactor(0.6)
        if !e.isLock { Text(NSLocalizedString(s.distance == nil ? "widget.distance_off" : "widget.apart", comment: "")).font(BZ.body(12)) }
      }.foregroundStyle(fg)
    case .memories:
      VStack(alignment: .leading, spacing: 4) {
        Text(NSLocalizedString("memory.on_this_day", comment: "").uppercased()).font(BZ.body(11)).tracking(1.5)
        if s.memories.isEmpty { Text(NSLocalizedString("widget.no_memories", comment: "")).font(BZ.body(13)) }
        ForEach(Array(s.memories.enumerated()), id: \.offset) { _, m in Text("\(m.year) · \(m.title)").font(BZ.display(15)).lineLimit(1) }
      }.foregroundStyle(fg)
    case .drawing:
      Canvas { ctx, size in
        for st in s.drawing ?? [] {
          var p = Path()
          let pts = stride(from: 0, to: st.pts.count - 1, by: 2).map { CGPoint(x: st.pts[$0] * size.width, y: st.pts[$0 + 1] * size.height) }
          guard let f = pts.first else { continue }
          p.move(to: f); pts.dropFirst().forEach { p.addLine(to: $0) }
          ctx.stroke(p, with: .color(st.c.map { BZ.stroke($0) } ?? fg), style: StrokeStyle(lineWidth: (st.w ?? 6) * size.width / 360, lineCap: .round, lineJoin: .round))
        }
      }
    case .thought:
      VStack(spacing: 4) {
        ZStack {
          Image(systemName: "heart.fill").font(.system(size: small ? 40 : 56)).foregroundStyle(e.isLock ? fg : BZ.tomato)
          DrawnEyes(color: e.isLock ? Color.white : BZ.ink, sleepy: false).frame(width: small ? 26 : 34, height: small ? 14 : 18).offset(y: -2)
        }
        if !e.isLock {
          Text(NSLocalizedString(s.thought?.waiting == true ? "widget.thought.waiting" : "widget.thought.tap", comment: "")).font(BZ.body(12)).multilineTextAlignment(.center).lineLimit(2)
        }
      }.foregroundStyle(fg).accessibilityLabel(NSLocalizedString("widget.thought", comment: ""))
    case .plant:
      if let p = s.garden?.plants.first(where: { $0.needs_water }) ?? s.garden?.plants.first {
        VStack(alignment: .leading, spacing: 4) {
          Text(p.name ?? NSLocalizedString("plant.\(p.species)", comment: "")).font(BZ.display(small ? 15 : 18)).lineLimit(1)
          Text(NSLocalizedString("garden.stage.\(p.stage_name)", comment: "")).font(BZ.body(12))
          Gauge(value: p.progress, in: 0...1) { EmptyView() }.gaugeStyle(.linearCapacity).tint(e.isLock ? fg : BZ.tomato)
          if !e.isLock { Text(NSLocalizedString(p.bloom ? "widget.plant.bloom" : (p.needs_water ? "widget.plant.thirsty" : "widget.plant.ok"), comment: "")).font(BZ.body(11)) }
        }.foregroundStyle(fg)
      } else { Text(NSLocalizedString("widget.garden.empty", comment: "")).font(BZ.body(12)).foregroundStyle(fg) }
    case .garden:
      if let g = s.garden {
        VStack(alignment: .leading, spacing: 6) {
          HStack { Image(systemName: "drop.fill"); Text("\(g.water)/\(g.water_cap)").font(BZ.display(16)); Spacer(); Text("\(g.plants.count) · \(g.bloom) ✿").font(BZ.body(12)) }
          ForEach(Array(g.plants.prefix(family == .systemLarge ? 8 : 3).enumerated()), id: \.offset) { _, p in
            HStack {
              Text(p.name ?? NSLocalizedString("plant.\(p.species)", comment: "")).font(BZ.body(13)).lineLimit(1)
              Spacer()
              Gauge(value: p.progress, in: 0...1) { EmptyView() }.gaugeStyle(.linearCapacity).tint(BZ.tomato).frame(width: 70)
            }
          }
          if g.plants.isEmpty { Text(NSLocalizedString("widget.garden.empty", comment: "")).font(BZ.body(13)) }
        }.foregroundStyle(fg)
      } else { Text(NSLocalizedString("widget.garden.empty", comment: "")).font(BZ.body(12)).foregroundStyle(fg) }
    case .tree:
      VStack(alignment: .leading, spacing: 4) {
        Image(systemName: (s.tree?.stage_idx ?? 0) < 2 ? "leaf" : "tree").font(.system(size: small ? 30 : 40))
        Text(s.tree.map { NSLocalizedString("tree.stage.\($0.stage)", comment: "") } ?? "—").font(BZ.display(15)).lineLimit(2)
        if let t = s.tree, !small { Text("\(t.days) " + NSLocalizedString("widget.days", comment: "")).font(BZ.body(12)) }
      }.foregroundStyle(fg)
    case .garden_pet, .pet, .pet_mood, .pet_room, .pet_names:
      PetWidgetBody(kind: kind, s: s, fg: fg, small: small, lock: e.isLock, names: names)
    }
  }
}

/// Zwierzak: obraz zapisany przez aplikację (src/pet/WidgetImages.tsx, ten sam rysunek co w podglądzie) + imię i stan z migawki.
struct PetWidgetBody: View {
  let kind: Kind; let s: Snapshot; let fg: Color; let small: Bool; let lock: Bool; let names: Bool

  var body: some View {
    if let p = s.pet {
      let state = String(format: NSLocalizedString("widget.pet.now", comment: "").replacingOccurrences(of: "{state}", with: "%@"), NSLocalizedString("widget.pet.mood.\(p.mood)", comment: ""))
      let pair = [s.names.me, s.names.partner].compactMap { $0 }.joined(separator: " · ")
      let sub = kind == .pet_names ? pair : (kind == .garden_pet ? NSLocalizedString("widget.garden_pet.sub", comment: "") : state)
      if lock {
        VStack(alignment: .leading) { Text(p.name).font(BZ.display(14)); Text(state).font(BZ.body(11)) }.foregroundStyle(fg)
      } else if kind == .pet_room || kind == .garden_pet {
        ZStack(alignment: .topLeading) {
          if let img = Store.image(kind == .pet_room ? "pet_room" : "pet_garden") { Image(uiImage: img).resizable().scaledToFill() }
          VStack(alignment: .leading) { Text(p.name).font(BZ.display(14)); if !small { Text(sub).font(BZ.body(11)) } }
            .padding(6).background(Color.white.opacity(0.9)).clipShape(RoundedRectangle(cornerRadius: 10)).padding(10).foregroundStyle(BZ.ink)
        }
      } else {
        HStack(spacing: 8) {
          if let img = Store.image("pet_plain") { Image(uiImage: img).resizable().scaledToFit().frame(maxWidth: small ? 92 : 120) }
          if !small || kind != .pet {
            VStack(alignment: .leading) { Text(p.name).font(BZ.display(small ? 14 : 17)).lineLimit(1); Text(sub).font(BZ.body(12)).lineLimit(2) }
          }
        }.foregroundStyle(fg)
      }
    } else {
      Text(NSLocalizedString("widget.pet.none", comment: "")).font(BZ.body(12)).foregroundStyle(fg)
    }
  }
}

struct BZWidget: Widget {
  let kind: Kind
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "bz.\(kind.rawValue)", provider: Provider()) { e in KindView(kind: kind, e: e) }
      .configurationDisplayName(kind.title)
      .description(NSLocalizedString("widget.\(kind.rawValue).desc", comment: ""))
      .supportedFamilies(kind.families)
      .contentMarginsDisabled()
  }
}

@main
struct BezSciemyWidgets: WidgetBundle {
  var body: some Widget {
    BZWidget(kind: .counter); BZWidget(kind: .mood); BZWidget(kind: .question); BZWidget(kind: .heart)
    BZWidget(kind: .countdown); BZWidget(kind: .streak); BZWidget(kind: .photo); BZWidget(kind: .note)
    BZWidget(kind: .battery); BZWidget(kind: .eyes); BZWidget(kind: .distance); BZWidget(kind: .memories)
    BZWidget(kind: .drawing)
    BZWidget(kind: .thought); BZWidget(kind: .garden); BZWidget(kind: .plant); BZWidget(kind: .tree); BZWidget(kind: .garden_pet)
    BZWidget(kind: .pet); BZWidget(kind: .pet_mood); BZWidget(kind: .pet_room); BZWidget(kind: .pet_names)
  }
}
