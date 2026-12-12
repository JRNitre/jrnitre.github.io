// Imported before each Markdown figure. The author can override these defaults.
#let dark = sys.inputs.at("theme", default: "light") == "dark"
#let ink = if dark { rgb("#c0caf5") } else { rgb("#1d1d1f") }
#let accent = if dark { rgb("#7aa2f7") } else { rgb("#0066cc") }

#let chapter-figure(body) = {
  set page(width: auto, height: auto, margin: 10pt, fill: none)
  set text(font: ("HarmonyOS Sans SC", "Noto Sans S Chinese", "Libertinus Serif"),
           size: 12pt, lang: "zh", fill: ink)
  set line(stroke: ink)
  set rect(stroke: ink)
  set circle(stroke: ink)
  body
}
