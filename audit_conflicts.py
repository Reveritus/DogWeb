import os, re
from collections import Counter

app_dir = "/home/codyle/goldweb"
os.chdir(app_dir)

print("=== 1. ДУБЛИ ПЕРЕХВАТОВ ФУНКЦИЙ В mob_menu_fix.js ===")
js = open("public/mob_menu_fix.js", encoding="utf-8").read()
wraps = re.findall(r"window\.([a-zA-Z0-9_]+)\s*=\s*(?:async\s+)?function", js)
for fn, cnt in Counter(wraps).most_common():
    flag = " <-- КОНФЛИКТ (множественный перехват)" if cnt > 1 else ""
    print(f"  window.{fn}: {cnt} раз(а){flag}")

print(f"\n=== 2. НАБЛЮДАТЕЛИ И СЛУШАТЕЛИ В mob_menu_fix.js ===")
print("  MutationObserver:", len(re.findall(r"new\s+MutationObserver", js)))
print("  addEventListener:", len(re.findall(r"addEventListener\(", js)))
print("  IIFE-блоков (function ...):", len(re.findall(r"\(function\s+[a-zA-Z0-9_]*\s*\(", js)))

print("\n=== 3. ПОВТОРЯЮЩИЕСЯ CSS-ПРАВИЛА В style.css ===")
css = open("public/style.css", encoding="utf-8").read()
selectors = re.findall(r"^([^{}@/\n][^{}\n]+)\{", css, re.M)
clean_sel = [s.strip() for s in selectors if len(s.strip()) > 3]
for sel, cnt in Counter(clean_sel).most_common(15):
    if cnt > 1:
        print(f"  [{cnt}x] {sel[:80]}")

print("\n=== 4. ПРОВЕРКА СИНТАКСИСА И ГЛОБАЛЬНЫХ ПЕРЕМЕННЫХ ===")
for fn in ["public/app.js", "public/forward.js", "public/about_guard.js", "public/mob_menu_fix.js"]:
    if os.path.exists(fn):
        print(f"  {fn}: {os.path.getsize(fn)} байт, строк: {len(open(fn, encoding='utf-8').readlines())}")
