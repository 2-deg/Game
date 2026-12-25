from pathlib import Path
root = Path(__file__).resolve().parent
src = root / "src"
css = (src / "ui.css").read_text(encoding="utf-8")
data_files = [
    "icons.js",
    "lore.js",
    "pathfinding.js",
    "fsm.js",
    "audio.js",
    "maps.js",
    "adaptiveField.js",
    "sprites.js",
    "simulation.js",
    "renderer.js",
    "models3d.js",
    "renderer3d.js",
    "preview3d.js",
]
data = "\n;\n".join((src / name).read_text(encoding="utf-8") for name in data_files)
engine = (src / "main.js").read_text(encoding="utf-8")
html = (src / "template.html").read_text(encoding="utf-8")
html = html.replace("/*__CSS__*/", css)
html = html.replace("/*__DATA__*/", data)
html = html.replace("/*__ENGINE__*/", engine)

(root / "index.html").write_text(html, encoding="utf-8")
print(f"Built Crownvale {root / 'index.html'} ({len(html)} chars)")
