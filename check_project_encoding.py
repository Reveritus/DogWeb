import os, subprocess

app_dir = "/home/codyle/goldweb"
os.chdir(app_dir)

exts = {".js", ".html", ".css", ".json", ".md", ".sh", ".example"}
skip_dirs = {"node_modules", ".git"}

print("=== 1. ПРОВЕРКА КОДИРОВКИ UTF-8, BOM, CRLF И СИМВОЛОВ ЗАМЕНЫ ===")
issues = 0
for root, dirs, files in os.walk("."):
    dirs[:] = [d for d in dirs if d not in skip_dirs]
    for f in sorted(files):
        if os.path.splitext(f)[1] not in exts:
            continue
        path = os.path.join(root, f)
        raw = open(path, "rb").read()
        has_bom = raw.startswith(b"\xef\xbb\xbf")
        has_crlf = b"\r\n" in raw
        try:
            text = raw.decode("utf-8")
            bad_repl = text.count("\ufffd")
            if has_bom or bad_repl:
                print(f"[WARN] {path}: BOM={has_bom}, replacement_chars={bad_repl}")
                issues += 1
            elif has_crlf:
                print(f"[INFO] {path}: содержит Windows CRLF (\\r\\n)")
        except UnicodeDecodeError as e:
            print(f"[ERR]  {path}: НЕВАЛИДНЫЙ UTF-8 ({e})")
            issues += 1

if issues == 0:
    print("Битых UTF-8 файлов и символов замены не обнаружено.")

print("\n=== 2. ПРОВЕРКА СИНТАКСИСА JS ===")
for js_file in ["server.js", "public/app.js", "public/forward.js", "public/about_guard.js", "public/mob_menu_fix.js", "public/sw.js"]:
    if os.path.exists(js_file):
        res = subprocess.run(["node", "--check", js_file], capture_output=True, text=True)
        print(f"[{'OK' if res.returncode == 0 else 'ERR'}] {js_file}" + (f"\n{res.stderr}" if res.returncode != 0 else ""))
