# 离线电子名片 · Offline Business Card

纯静态单页 + PWA。**首次访问后即可断网查看**，扫码即存联系人，支持「添加到主屏幕」像 App 一样打开。
零后端、零依赖、零 CDN：字体、图标、二维码生成器全部本地托管。

当前内容取自商家的阿里巴巴国际站店铺（Henan Plasroot New Materials Co., Ltd. / PLASROOT）。页面未展示联系人姓名、电话、邮箱、微信，这四项先留空并在页面上显示「待补充」，填进 `js/config.js` 即自动出现。

---

## 1. 目录结构

```
offline-business-card/
├── index.html                  # 单页结构（语义化标签 + 内联 SVG 图标精灵）
├── manifest.webmanifest        # PWA 清单：名称、图标、standalone 显示
├── sw.js                       # Service Worker：预缓存 + 离线策略
├── netlify.toml                # Netlify 部署与缓存头
├── vercel.json                 # Vercel 部署与缓存头
├── .nojekyll                   # GitHub Pages 用，避免 Jekyll 处理静态文件
├── css/
│   └── style.css               # 全部样式（含响应式、打印、减少动效适配）
├── js/
│   ├── config.js               # ★ 唯一数据源：姓名/职位/电话/邮箱/社交/站点地址/密码
│   ├── app.js                  # 渲染、复制、保存联系人、二维码切换、SW 注册
│   ├── vcard.js                # vCard 3.0 生成、折行转义、下载/系统分享
│   ├── qr.js                   # 自研二维码编码器（Byte 模式，版本 1–40）
│   └── qr-tables.js            # 规范数据表（纠错分块 + 定位图案坐标，自动生成）
├── assets/
│   ├── avatar.png              # 头像（可直接替换成真人照片，正方形 ≥512px）
│   ├── logo-mark.svg           # 品牌标记
│   ├── fonts/                  # 本地字体（Barlow Condensed / Inter，SIL OFL 1.1）
│   └── icons/                  # favicon.svg / 192 / 512 / maskable / apple-touch
└── tools/
    ├── gen-icons.py            # 重新生成 PWA 图标与头像占位图
    └── gen-qr-tables.py        # 重新生成 js/qr-tables.js
```

---

## 2. 本地预览

Service Worker 只能在 `http(s)://` 或 `localhost` 下工作，**不要直接双击 index.html**（`file://` 不支持 SW，页面会提示「用本地服务器或 HTTPS 打开才能离线」）。

```bash
cd offline-business-card
python -m http.server 8080
# 或：npx serve .
```

打开 <http://localhost:8080> → 刷新一次等页脚出现「离线缓存已就绪」→ 断网再刷新，页面仍然完整。

---

## 3. 改内容：只动 `js/config.js`

| 字段 | 作用 |
| --- | --- |
| `person.*` | 姓名、职位、公司、部门、城市、一句话简介；`familyName/givenName` 用于 vCard 的 `N` 字段 |
| `contact.*` | 电话（`display` 展示 / `e164` 拨号）、WhatsApp、邮箱、微信、官网 |
| `contactItems[]` | 联系方式列表，**加一条就多一行**，自动生成拨号/复制按钮 |
| `stats[]` / `facts[]` / `badges[]` / `capabilities[]` | 数据条、资料表、资质标签、能力标签 |
| `site.url` | 二维码第二个标签（「本页链接」）的内容，部署后改成真实地址 |
| `meta.version` | 页脚版本号，改内容时顺手加一 |
| `lock.*` | 可选访问密码（见第 7 节） |

替换头像：用同名正方形图片覆盖 `assets/avatar.png`（建议 ≥512×512）。
换图标配色：改 `tools/gen-icons.py` 里的 `ORANGE/INK`，再执行 `python tools/gen-icons.py`。

---

## 4. 关键实现

### 4.1 二维码：自己算，不联网

商用二维码库大多要 CDN，断网就废。这里内置了一个 ~400 行的编码器：

- Byte 模式（UTF-8），自动选版本 1–40，纠错等级 M；
- Reed–Solomon 纠错 + 8 种掩码按 ISO/IEC 18004 罚分规则择优；
- 规范数据表由 `tools/gen-qr-tables.py` 生成，运行时不依赖任何第三方库。

名片里有两个二维码，都**现场生成**：

| 标签 | 内容 | 当前尺寸 |
| --- | --- | --- |
| 联系人 vCard | 精简 vCard（姓名/公司/职位/手机/邮箱） | 当前未填电话邮箱：V9 · 53×53；补全后约 V10–V11 |
| 本页链接 | `CARD.site.url` | V3 · 29×29 |

精简版故意省掉 `TYPE=` 参数、部门、地址、备注——少 60 字节，二维码就能少一圈（61×61 → 57×57），扫码更快。

```js
// js/app.js —— 二维码绘制
const qr = window.MiniQR.render(canvas, payload, {
  level: 'M', pixelSize: 720, margin: 4, light: '#ffffff', dark: '#0e0d0b',
});
qrMeta.textContent = 'V' + qr.version + ' · ' + qr.size + '×' + qr.size + ' · EC ' + qr.level;
```

### 4.2 保存联系人：手机走系统分享，桌面走下载

```js
// js/vcard.js —— 摘要
function build(card, { compact }) {
  const lines = [
    'BEGIN:VCARD', 'VERSION:3.0',
    `N:${esc(last)};${esc(first)};;;`,
    `FN:${esc(name)}`,
    `ORG:${esc(company)}${compact ? '' : ';' + esc(department)}`,
    `TITLE:${esc(title)}`,
    `TEL;TYPE=CELL,VOICE:${esc(e164)}`,
    `EMAIL;TYPE=INTERNET,WORK:${esc(email)}`,
    `ADR;TYPE=WORK:;;${esc(city)};;;${esc(country)}`,
    'END:VCARD',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';  // 必须 CRLF，否则部分客户端只读到第一行
}
```

- 换行 `CRLF`、特殊字符 `\ ; ,` 转义、超过 75 字节按 UTF-8 折行（不会把汉字切成半个）；
- 手机端优先 `navigator.share({ files })`：iOS 可直接「存储到通讯录」，Android 走系统分享；
- 桌面端 `Blob + <a download>` 下载 `姓名-公司.vcf`。

### 4.3 离线：两条策略

```js
// sw.js
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;
  // 页面：网络优先，4s 超时回落缓存 → 内容最新，离线也不白屏
  if (req.mode === 'navigate') event.respondWith(networkFirst(req));
  // 静态资源：缓存优先 + 后台更新 → 秒开
  else event.respondWith(staleWhileRevalidate(req));
});
```

安装时把 19 个文件逐个塞进缓存（单个失败不会让整个安装失败）；新版本装好后不自动接管，页面会出现「发现新版本 · 点击更新」，避免用户正在看的内容突然被替换。

### 4.4 「添加到主屏幕」

`manifest.webmanifest` 里 `display: standalone`、`start_url: "./?src=pwa"`、图标含 512 `maskable`（安全区内留白，圆角/圆形图标都不会被裁）。
浏览器触发 `beforeinstallprompt` 时，右上角会出现「安装到桌面」按钮。

---

## 5. 部署（三选一，都必须 HTTPS）

### GitHub Pages

```bash
cd offline-business-card
git init && git add . && git commit -m "feat: offline business card"
git branch -M main
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git push -u origin main
```

仓库 **Settings → Pages → Source: Deploy from a branch → main / (root) → Save**，
约 1 分钟后访问 `https://<用户名>.github.io/<仓库名>/`。

- 项目页是子路径部署，本项目所有资源都用相对路径 + `./`，无需改配置；
- 已放 `.nojekyll`，避免 Jekyll 忽略特殊文件；
- GitHub Pages 不能自定义响应头。`sw.js` 的更新由浏览器自己控制（最多 24 小时检查一次），发版后想立刻生效：页脚点「清除缓存并刷新」。

### Vercel

```bash
npm i -g vercel
vercel          # 首次：Framework 选 Other，Build Command 留空，Output Directory 填 .
vercel --prod
```

`vercel.json` 已配好 `sw.js` 的 `no-cache` 头，保证版本能及时更新。

### Netlify

拖拽：把整个 `offline-business-card` 文件夹拖到 <https://app.netlify.com/drop> 即可。
命令行：

```bash
npm i -g netlify-cli
netlify deploy --prod --dir=.
```

`netlify.toml` 已配好发布目录与缓存头。

---

## 6. 发版流程（很重要）

1. 改 `js/config.js`（内容）和 `CARD.meta.version`（版本号）；
2. 把 `sw.js` 顶部的 `VERSION` 加一（如 `v1.0.0` → `v1.0.1`）——**这一步决定用户能不能拿到新缓存**；
3. 重新部署。

老用户下次打开会看到「发现新版本 · 点击更新」，点击后新 SW 接管并自动刷新；旧缓存（`card-*`）在激活时自动清掉。

---

## 6.5 多张名片与网址管理

仓库根目录 = 根名片（销售团队那张），每位业务员一张子名片，**子目录名就是网址**。

| 角色 | 目录 | 网址 |
| --- | --- | --- |
| 根名片 | `/` | `https://silas-ye.github.io/subendao/` |
| 子名片 | `/<slug>/` | `https://silas-ye.github.io/subendao/<slug>/` |

### slug 规则

- 只允许小写字母、数字、连字符，2-30 位；
- 推荐 `姓名拼音`（`wang-wei`）或 `姓名-工号`（`sales-02`）；
- 保留字不能用：`assets` `css` `js` `tools` `dist` `cards` `qr` `index` `api`；
- **发布后不要改名**。确需改名，在旧目录留一个跳转页：

```html
<meta http-equiv="refresh" content="0; url=../new-slug/">
```

### 花名册不进公开仓库

`cards.json` 含每个人的姓名/电话/邮箱，已加入 `.gitignore`，**只存在你本机**。
仓库里留的是 `cards.example.json` 模板；换机器工作时先复制一份：

```bash
cp cards.example.json cards.json
```

> 因为 GitHub Pages 会把分支里的所有文件都公开托管，花名册一旦提交就等于公开通讯录。

### 新增一张名片

1. 在 `cards.json` 的 `cards` 数组里追加一条（照 `_示例_新增一张名片时照这个写`）；
2. 头像放 `assets/`，填 `avatar` 字段（不填则沿用默认 logo）；
3. 生成并写入仓库：

```bash
python tools/build-multicard.py --publish
git add -A && git commit -m "feat: 新增 <name> 名片" && git push
```

`--publish` 会顺带更新根目录的 `URLS.md`（地址总清单）和每张卡的版本号。

### 生成物说明

- 每张子名片是**独立目录**，自带 `css/ js/ assets/ sw.js manifest`，可整目录打包发给本人，也能单独部署；
- 子名片自动写入 `<meta name="robots" content="noindex, nofollow">`，不会被搜索引擎收录；根名片保留收录；
- Service Worker 缓存键按 slug 隔离：`card-v1.8.4` / `card-wang-wei-v1.8.4`，改一张不会让别人的缓存失效；
- 只预览不写仓库：`python tools/build-multicard.py`（输出到同级 `dist/`）。

### 发版影响面

改 `site.version` 后重新 `--publish`，全部名片统一升版本，各自缓存键一起变；只改某人的电话也照样整体升一版最省事。

---
## 6.6 链接为什么会失效，以及怎么恢复

线上的地址是 `https://silas-ye.github.io/subendao/` 加各人子目录。它们**不依赖任何本机进程**，
只要下面四条同时成立就一直有效：

| 条件 | 现状 | 谁来保证 |
| --- | --- | --- |
| 仓库保持**公开** | 公开 | 不要改成 Private（免费版 Pages 不支持私有仓库） |
| 仓库不被删除、不被归档 | 正常 | 不要删仓库；归档后 Pages 停止部署 |
| GitHub 账号可正常登录 | 正常 | 记住账号密码 + 绑定二次验证的恢复码 |
| 不违反 GitHub Pages 使用条款 | 合规 | 不要放盗版、欺诈、成人内容 |

### 已知的三种失效场景

1. **仓库转私有或删除** → Pages 立即 404
2. **账号丢失**（忘记密码、二次验证设备丢失且无恢复码）→ 无法再部署，页面最终下线
3. **平台层面变动**（GitHub 调整免费政策）→ 概率低，但非零

### 恢复步骤（换电脑 / 换账号都适用）

```bash
git clone https://github.com/silas-ye/plasroot.git
cd plasroot
# 本机需要 cards.json（花名册不进仓库），从备份或 cards.example.json 恢复
cp cards.example.json cards.json
python tools/build-multicard.py --publish
git add -A && git commit -m "restore" && git push
```

仓库设置里确认：Settings → Pages → Source = `main` / `/ (root)`，HTTPS 勾选。

### 想要真正的“永久”

GitHub Pages 的地址绑定在账号上，本质上是**长期**而非**永久**。要跨平台成立，只有一条路：
买一个自己的域名（如 `dzp-card.com`），在仓库根放 `CNAME` 文件指向它，再把 DNS 的 CNAME 记录指到
`silas-ye.github.io`。域名每年续费，但**地址本身由你掌握**，将来换托管（Cloudflare Pages、Vercel、自建服务器）
都不需要改客户手里的链接。

> 域名是唯一需要花钱的环节；除此之外当前方案已经是零成本、零维护、带 HTTPS 的最优解。

### 本地备份

每次发版都会重新打包 `offline-business-card.zip`（含全部名片目录与单文件版）。
建议每隔一段时间把它和 `cards.json` 一起存到网盘或移动硬盘——这两样东西足以从零重建整站。

## 7. 可选：访问密码（了解它的边界）

`config.lock.enabled = true` 后会先显示密码框，校验用的是 **SHA-256 哈希**（不存明文），解锁状态只存在当前标签页的 `sessionStorage`。

生成哈希：

```bash
python -c "import hashlib;print(hashlib.sha256(b'你的密码').hexdigest())"
```

或浏览器控制台：

```js
crypto.subtle.digest('SHA-256', new TextEncoder().encode('你的密码'))
  .then(b => console.log([...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('')));
```

把结果填进 `config.lock.hash`。

> ⚠️ 纯前端校验只是「防误看」，不是安全边界：任何人都能查看源码、直接读取页面数据。
> 真的需要保护，请把敏感内容放到需要登录的后端（如 Netlify Identity、Cloudflare Access），前端只留公开信息。

---

## 8. 已知限制

| 场景 | 表现 |
| --- | --- |
| 直接双击 `index.html`（`file://`） | 页面能看，但 SW 不工作，页脚提示需用本地服务器/HTTPS |
| 微信 / 部分 App 内置浏览器 | 多数不支持 Service Worker，联网可看、断网不可 |
| iOS Safari | 需「分享 → 添加到主屏幕」；点「保存到通讯录」会走系统分享面板或存到「文件」App |
| 首次访问即断网 | 必须至少成功访问一次，缓存才会写入 |
| 站内图片/字体 | 全部本地文件（无外链），所以断网不会掉图掉字 |

---

## 9. 自检记录（本机实测）

| 项目 | 结果 |
| --- | --- |
| 二维码解码（ZXing-C++） | 本页两枚二维码均可还原：精简 vCard、页面 URL；另测 v1 / v3 / v15 同样通过 |
| Reed–Solomon 纠错码字 | 与 `reedsolo` 独立实现逐字节一致（v1-M） |
| 结构比对 | v11 的 492 个功能图形模块与参考实现完全一致 |
| 视口 390×844 | `scrollWidth == clientWidth == 390`，无横向溢出 |
| 桌面 1280×900 | 两栏布局生效（`612px 268px`），二维码 218px |
| Service Worker | 注册成功、19 个资源全部入缓存 |
| 真断网（杀掉本地服务器后重载） | 页面完整渲染、二维码重新生成、字体正常、联系方式 5 行齐全 |
| 控制台错误 | 0 |

字体许可：**Barlow Condensed**、**Inter** 均为 SIL Open Font License 1.1，可商用、可随站点分发。

## 10. 单文件版（把整张名片当附件发出去）

需要「双击就能看、不依赖服务器和同目录资源」时，可以再打一个自包含 HTML：

```bash
# 1) 先启动本地预览（默认 8080）
python -m http.server 8080

# 2) 抓一份渲染后的 DOM + 二维码 PNG（需要 node + Edge/Chrome）
node tools/snapshot.js ../_verify/snapshot.json

# 3) 组装单文件版
python tools/build-standalone.py _verify/snapshot.json ../plasroot-card.html
```

产物把 CSS、头像、二维码、vCard 数据全部内联，**0 个外部请求**，约 88KB；代价是去掉了 Service Worker 与 manifest（不能「添加到主屏幕」），字体改用系统窄体（Bahnschrift / Arial Narrow）以控制体积。
适合微信/邮件发单个文件；需要离线安装体验时用多文件版本。
