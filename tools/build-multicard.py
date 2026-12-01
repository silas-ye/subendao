"""按 cards.json 生成多张名片。

用法：
  python tools/build-multicard.py              # 只生成到 ../dist/ 预览，不动仓库
  python tools/build-multicard.py --publish     # 直接写进仓库根目录（GitHub Pages 用）

产物：
  <仓库根>/                    ← 根名片（slug 为空的那张，即首页）
  <仓库根>/<slug>/             ← 其余名片
  <仓库根>/URLS.md             ← 自动生成的地址清单，便于管理

设计：
  - 模板只有一份（仓库根），每张子名片只覆盖 config.js / sw.js / manifest / 头像
  - 子名片目录名 = 网址，发布后不要再改；要改名就留一个跳转页
  - 每张子名片写入 noindex，避免被搜索引擎收录
"""

import datetime
import json
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(os.path.dirname(ROOT), 'dist')

SKIP_DIRS = {'tools', 'node_modules', '.git', '__pycache__'}
SKIP_FILES = {'cards.json', 'cards.example.json', 'README.md', 'netlify.toml', 'vercel.json', 'URLS.md'}

# 目录名会被占用，不能拿来当 slug
RESERVED = {'assets', 'css', 'js', 'tools', 'dist', 'cards', 'qr', 'index', 'api'}
SLUG_RE = re.compile(r'^[a-z0-9][a-z0-9-]{1,29}$')


def digits(value):
    return re.sub(r'\D', '', value or '')


def validate(spec):
    """校验 slug：格式、保留字、重复、与已有目录冲突。"""
    seen = set()
    errors = []
    for card in spec['cards']:
        slug = (card.get('slug') or '').strip()
        if not slug:
            if 'root' in seen:
                errors.append('只能有一张根名片（slug 为空）')
            seen.add('root')
            continue
        if not SLUG_RE.match(slug):
            errors.append('slug 不合法：%r（只允许小写字母/数字/连字符，2–30 位）' % slug)
        if slug in RESERVED:
            errors.append('slug 是保留字：%s' % slug)
        if slug in seen:
            errors.append('slug 重复：%s' % slug)
        if card.get('name', '').strip() == '':
            errors.append('slug=%s 缺少 name' % slug)
        seen.add(slug)
    return errors


def copy_template(target, other_slugs):
    if os.path.isdir(target):
        shutil.rmtree(target)
    os.makedirs(target, exist_ok=True)
    for entry in os.listdir(ROOT):
        if entry in SKIP_DIRS or entry in SKIP_FILES or entry in other_slugs:
            continue
        if entry.startswith('.'):
            continue
        src = os.path.join(ROOT, entry)
        # os.makedirs 已经把目标目录建出来了，别把自己拷进自己
        if os.path.abspath(src) == os.path.abspath(target):
            continue
        dst = os.path.join(target, entry)
        if os.path.isdir(src):
            shutil.copytree(src, dst)
        else:
            shutil.copy2(src, dst)


def build_config(card, defaults, site_url, version, updated):
    person = dict(defaults['person'])
    person.update({
        'name': card['name'],
        'familyName': card.get('familyName', ''),
        'givenName': card.get('givenName', ''),
        'initials': card.get('initials', ''),
        'department': card.get('department', person.get('department', '')),
    })

    phone = (card.get('phone') or '').strip()
    whatsapp = (card.get('whatsapp') or phone).strip()

    config = {
        'meta': {'version': version, 'updatedAt': updated, 'themeColor': '#0A0A0B'},
        'person': person,
        'contact': {
            'phone': {'display': phone, 'e164': ('+' + digits(phone)) if phone else '', 'type': 'CELL'},
            'whatsapp': {'display': whatsapp, 'number': digits(whatsapp)},
            'email': (card.get('email') or '').strip(),
            'wechat': (card.get('wechat') or '').strip(),
            'website': (card.get('website') or '').strip(),
        },
        'contactItems': defaults['contactItems'],
        'stats': defaults['stats'],
        'facts': defaults['facts'],
        'badges': defaults['badges'],
        'capabilities': defaults['capabilities'],
        'quote': defaults['quote'],
        'site': {'url': site_url},
    }
    return 'window.CARD = ' + json.dumps(config, ensure_ascii=False, indent=2) + ';\n'


def write_manifest(target, card, company_short, is_root=False):
    path = os.path.join(target, 'manifest.webmanifest')
    with open(path, encoding='utf-8') as fh:
        manifest = json.load(fh)
    if is_root:
        # 根名片代表公司，模板里的 manifest 已经是正式命名，不去动它
        return
    manifest['name'] = '%s · %s 电子名片' % (card['name'], company_short)
    manifest['short_name'] = card.get('initials') or card['name']
    manifest['description'] = '%s — %s' % (card['name'], company_short)
    with open(path, 'w', encoding='utf-8') as fh:
        json.dump(manifest, fh, ensure_ascii=False, indent=2)


def sync_version(target, version):
    path = os.path.join(target, 'index.html')
    with open(path, encoding='utf-8') as fh:
        html = fh.read()
    html = re.sub(r'\?v=[\d.]+', '?v=' + version, html)
    with open(path, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(html)

    path = os.path.join(target, 'sw.js')
    with open(path, encoding='utf-8') as fh:
        js = fh.read()
    js = re.sub(r"var VERSION = 'v[\d.]+';", "var VERSION = 'v" + version + "';", js)
    js = re.sub(r"var BUILD = '[\d.]+';", "var BUILD = '" + version + "';", js)
    js = re.sub(r'\?v=[\d.]+', '?v=' + version, js)
    with open(path, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(js)


def inject_slug(target, slug):
    path = os.path.join(target, 'sw.js')
    with open(path, encoding='utf-8') as fh:
        text = fh.read()
    text = re.sub(r"var SLUG = '[^']*';", "var SLUG = '%s';" % slug, text, count=1)
    with open(path, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(text)


def inject_noindex(target):
    path = os.path.join(target, 'index.html')
    with open(path, encoding='utf-8') as fh:
        html = fh.read()
    if 'name="robots"' in html:
        return
    html = html.replace('<head>', '<head>\n  <meta name="robots" content="noindex, nofollow">', 1)
    with open(path, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(html)


def apply_avatar(target, card):
    rel = (card.get('avatar') or '').strip()
    if not rel:
        return
    src = rel if os.path.isabs(rel) else os.path.join(ROOT, rel)
    if not os.path.exists(src):
        print('  ! 头像不存在，跳过:', rel)
        return
    dst = os.path.join(target, 'assets', 'avatar.png')
    # 根名片发布时源和目标是同一个文件，复制会因占用失败，直接跳过
    if os.path.abspath(src) == os.path.abspath(dst):
        return
    shutil.copy2(src, dst)


def render_card(target, card, defaults, site_url, version, updated, is_root):
    sync_version(target, version)
    with open(os.path.join(target, 'js', 'config.js'), 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(build_config(card, defaults, site_url, version, updated))
    inject_slug(target, (card.get('slug') or '').strip())
    write_manifest(target, card, defaults['person']['companyShort'], is_root)
    apply_avatar(target, card)
    if not is_root:
        inject_noindex(target)


def write_registry(path, rows):
    lines = [
        '# 名片地址清单',
        '',
        '> 本文件由 `tools/build-multicard.py` 自动生成，不要手改。',
        '',
        '| 目录 | 姓名 | 网址 |',
        '| --- | --- | --- |',
    ]
    for slug, name, url in rows:
        lines.append('| `%s` | %s | %s |' % (slug or '(根)', name, url))
    lines += [
        '',
        '## 规则',
        '',
        '- 目录名即网址，**发布后不要改名**；确需改名时，旧目录留一个跳转页指向新地址。',
        '- slug 只允许小写字母、数字、连字符，2–30 位；`assets` `css` `js` `tools` `dist` 等为保留字。',
        '- 子名片自动带 `noindex`，不会被搜索引擎收录；根名片可正常收录。',
        '- 每张名片有独立的 Service Worker 缓存键 `card-<slug>-vX.Y.Z`，改一张不影响其他。',
    ]
    with open(path, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write('\n'.join(lines) + '\n')


REDIRECT_HTML = """<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>名片已迁移</title>
<link rel="canonical" href="%(url)s">
<meta name="robots" content="noindex, nofollow">
<meta http-equiv="refresh" content="0; url=%(url)s">
<style>
  html,body{height:100%%;margin:0}
  body{display:grid;place-items:center;background:#12100c;color:#f2eee6;
       font:14px/1.6 -apple-system,"Segoe UI",Roboto,"Noto Sans SC",sans-serif;text-align:center}
  a{color:#ff5a1f}
  p{margin:0;padding:24px}
</style>
</head>
<body>
<p>名片已迁至 <a href="%(url)s">%(url)s</a>，正在跳转…</p>
<script>
/* 旧地址可能留着上一版注册的 Service Worker，先注销再跳转，避免它继续吐旧页面 */
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then(function (list) {
    list.forEach(function (reg) {
      if (reg.scope.indexOf(location.pathname) === 0) { reg.unregister(); }
    });
  }).catch(function () {});
}
if (window.caches && caches.keys) {
  caches.keys().then(function (keys) {
    keys.forEach(function (key) {
      if (key.indexOf('card-%(alias)s-') === 0) { caches.delete(key); }
    });
  }).catch(function () {});
}
location.replace('%(url)s' + location.search + location.hash);
</script>
</body>
</html>
"""


def write_redirect(out_root, alias, slug):
    """旧地址留一个跳转页，避免客户手里的老链接 404。"""
    alias = (alias or '').strip()
    if not alias:
        return
    dest = os.path.join(out_root, alias)
    if os.path.isdir(dest):
        shutil.rmtree(dest)
    os.makedirs(dest, exist_ok=True)
    url = '../' + slug + '/'
    with open(os.path.join(dest, 'index.html'), 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(REDIRECT_HTML % {'url': url, 'alias': alias})
    print('%-10s  -> 跳转到 /%s/' % (alias, slug))


def main():
    publish = '--publish' in sys.argv

    with open(os.path.join(ROOT, 'cards.json'), encoding='utf-8') as fh:
        spec = json.load(fh)

    errors = validate(spec)
    if errors:
        print('卡片清单有问题：')
        for e in errors:
            print('  -', e)
        sys.exit(1)

    origin = spec['site']['origin']
    version = spec['site']['version']
    updated = datetime.date.today().isoformat()
    defaults = spec['defaults']

    slugs = {(c.get('slug') or '').strip() for c in spec['cards']}
    sub_slugs = {s for s in slugs if s}
    # 别名目录也不能被当作模板内容复制进新名片
    alias_dirs = set()
    for c in spec['cards']:
        alias_dirs.update((a or '').strip() for a in (c.get('aliases') or []))
    avoid_dirs = sub_slugs | alias_dirs
    out_root = ROOT if publish else DIST

    if not publish and os.path.isdir(DIST):
        shutil.rmtree(DIST)
    os.makedirs(out_root, exist_ok=True)

    rows = []
    for card in spec['cards']:
        slug = (card.get('slug') or '').strip()
        is_root = not slug
        target = out_root if is_root else os.path.join(out_root, slug)
        site_url = origin if is_root else origin + slug + '/'

        # 发布模式下根名片就是仓库根，不能把模板再复制一遍到自己身上
        if not (publish and is_root):
            copy_template(target, avoid_dirs - {slug})

        render_card(target, card, defaults, site_url, version, updated, is_root)
        for alias in card.get('aliases') or []:
            write_redirect(out_root, alias, slug)
        rows.append((slug, card['name'], site_url))
        print('%-10s -> %s' % (slug or '(root)', site_url))

    write_registry(os.path.join(out_root, 'URLS.md'), rows)
    print('\n完成：%d 张名片，输出目录 %s' % (len(spec['cards']), out_root))
    if publish:
        print('下一步：git add -A && git commit -m "..." && git push')


if __name__ == '__main__':
    main()
