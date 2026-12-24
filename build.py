from pathlib import Path
root = Path(__file__).resolve().parent
css = (root / "unciv-style.css").read_text(encoding="utf-8")
data_files = [
    "data-roles.js",
    "variants.js",
    "questions-foundation-science.js",
    "questions-engineering.js",
    "questions-software-a.js",
    "questions-software-b1.js",
    "questions-cyber.js",
    "questions-software-b2.js",
    "ruleset-data.js",
    "campaign-data.js",
    "unciv-map-data.js",
]
data = "\n;\n".join((root / name).read_text(encoding="utf-8") for name in data_files)
engine = (root / "unciv-engine.js").read_text(encoding="utf-8")
html = (root / "unciv-template.html").read_text(encoding="utf-8")
html = html.replace("/*__CSS__*/", css)
html = html.replace("/*__DATA__*/", data)
html = html.replace("/*__ENGINE__*/", engine)

(root / "index.html").write_text(html, encoding="utf-8")
print(f"Built {root / 'index.html'} ({len(html)} chars)")
