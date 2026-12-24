from pathlib import Path
root = Path(__file__).resolve().parent
workspace = root.parent
css = (root / "style.css").read_text(encoding="utf-8")
data_files = [
    "data-roles.js",
    "variants.js",
    "questions-foundation-science.js",
    "questions-engineering.js",
    "questions-software-a.js",
    "questions-software-b1.js",
    "questions-cyber.js",
    "questions-software-b2.js",
]
data = "\n;\n".join((root / name).read_text(encoding="utf-8") for name in data_files)
engine = (root / "engine.js").read_text(encoding="utf-8")
html = (root / "template.html").read_text(encoding="utf-8")
html = html.replace("/*__CSS__*/", css)
html = html.replace("/*__DATA__*/", data)
html = html.replace("/*__ENGINE__*/", engine)

out_name = "mindisles.html"
(workspace / out_name).write_text(html, encoding="utf-8")
(root / "index.html").write_text(html, encoding="utf-8")
print(f"Built {workspace / out_name} ({len(html)} chars)")
print(f"Built {root / 'index.html'} ({len(html)} chars)")
