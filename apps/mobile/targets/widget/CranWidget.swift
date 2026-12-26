import SwiftUI
import WidgetKit

// "Reste à manger" widget (S8-2). The app writes the coming days in the App Group at each change
// (src/widget/): the target of a day changes at midnight without opening the app.

private let appGroup = "group.fr.johanpoyet.cran"
private let storageKey = "days"

struct Day: Decodable {
  let date: String
  let targetKcal: Int
  let eatenKcal: Int
  let targetProteinG: Int
  let eatenProteinG: Int

  static let sample = Day(
    date: "", targetKcal: 2900, eatenKcal: 1660, targetProteinG: 150, eatenProteinG: 82)
}

struct DayEntry: TimelineEntry {
  let date: Date
  /// Nil when signed out, before the first target, or after the last day written by the app.
  let day: Day?
}

private func readDays() -> [Day] {
  guard
    let json = UserDefaults(suiteName: appGroup)?.string(forKey: storageKey),
    let days = try? JSONDecoder().decode([Day].self, from: Data(json.utf8))
  else { return [] }
  return days
}

private func calendar() -> Calendar {
  var calendar = Calendar(identifier: .gregorian)
  calendar.timeZone = .current
  return calendar
}

/// Local day "YYYY-MM-DD", as in the app.
private func dayKey(_ date: Date) -> String {
  let parts = calendar().dateComponents([.year, .month, .day], from: date)
  return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
}

struct DayProvider: TimelineProvider {
  func placeholder(in context: Context) -> DayEntry {
    DayEntry(date: .now, day: .sample)
  }

  func getSnapshot(in context: Context, completion: @escaping (DayEntry) -> Void) {
    let today = readDays().first { $0.date == dayKey(.now) }
    completion(DayEntry(date: .now, day: today ?? (context.isPreview ? .sample : nil)))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<DayEntry>) -> Void) {
    let days = readDays()
    var date = Date.now
    var entries: [DayEntry] = []
    // One entry a day, up to the first day without data, which asks to open Cran.
    while true {
      let key = dayKey(date)
      let day = days.first { $0.date == key }
      entries.append(DayEntry(date: date, day: day))
      guard day != nil,
        let next = calendar().date(
          byAdding: .day, value: 1, to: calendar().startOfDay(for: date))
      else { break }
      date = next
    }
    // The app reloads the widget at each change.
    completion(Timeline(entries: entries, policy: .never))
  }
}

private func number(_ value: Int) -> String {
  value.formatted(.number.locale(Locale(identifier: "fr_FR")))
}

struct Bar: View {
  let value: Int
  let total: Int
  let color: Color

  var body: some View {
    GeometryReader { geometry in
      let share = total > 0 ? min(Double(value) / Double(total), 1) : 0
      ZStack(alignment: .leading) {
        Capsule().fill(Color("track"))
        Capsule().fill(color).frame(width: geometry.size.width * share).widgetAccentable()
      }
    }
    .frame(height: 8)
    .accessibilityHidden(true)
  }
}

struct Calories: View {
  let day: Day

  var body: some View {
    let left = day.targetKcal - day.eatenKcal
    VStack(alignment: .leading, spacing: 4) {
      Text(left >= 0 ? "Il te reste" : "Au-dessus de")
        .font(.caption).fontWeight(.medium).foregroundStyle(Color("muted"))
      HStack(alignment: .firstTextBaseline, spacing: 4) {
        Text(number(abs(left)))
          .font(.system(size: 32, weight: .heavy)).foregroundStyle(Color("ink"))
        Text("kcal").font(.footnote).fontWeight(.semibold).foregroundStyle(Color("muted"))
      }
      .lineLimit(1).minimumScaleFactor(0.6)
      Bar(value: day.eatenKcal, total: day.targetKcal, color: Color("$accent"))
    }
    .accessibilityElement(children: .combine)
  }
}

struct Protein: View {
  let day: Day

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text("Protéines")
        .font(.caption).fontWeight(.medium).foregroundStyle(Color("muted"))
      HStack(alignment: .firstTextBaseline, spacing: 3) {
        Text(number(day.eatenProteinG))
          .font(.system(size: 17, weight: .bold)).foregroundStyle(Color("ink"))
        Text("/ \(number(day.targetProteinG)) g")
          .font(.footnote).fontWeight(.medium).foregroundStyle(Color("muted"))
      }
      .lineLimit(1).minimumScaleFactor(0.7)
      Bar(value: day.eatenProteinG, total: day.targetProteinG, color: Color("protein"))
    }
    .accessibilityElement(children: .combine)
    .accessibilityLabel(
      "Protéines : \(day.eatenProteinG) grammes sur \(day.targetProteinG)")
  }
}

struct CranWidgetView: View {
  @Environment(\.widgetFamily) private var family
  let entry: DayEntry

  var body: some View {
    content
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
      .containerBackground(Color("$widgetBackground"), for: .widget)
      .widgetURL(URL(string: entry.day == nil ? "cran:///" : "cran:///add"))
  }

  @ViewBuilder private var content: some View {
    if let day = entry.day {
      if family == .systemMedium {
        HStack(alignment: .bottom, spacing: 24) {
          Calories(day: day)
          Protein(day: day)
        }
      } else {
        VStack(alignment: .leading, spacing: 0) {
          Calories(day: day)
          Spacer(minLength: 8)
          Protein(day: day)
        }
      }
    } else {
      VStack(alignment: .leading, spacing: 4) {
        Text("Cran").font(.headline).fontWeight(.heavy).foregroundStyle(Color("$accent"))
        Text("Ouvre l’app pour voir ta journée.")
          .font(.footnote).fontWeight(.medium).foregroundStyle(Color("muted"))
      }
    }
  }
}

@main
struct CranWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "CranToday", provider: DayProvider()) { entry in
      CranWidgetView(entry: entry)
    }
    .configurationDisplayName("Reste à manger")
    .description("Les calories qu’il te reste et tes protéines du jour.")
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}
