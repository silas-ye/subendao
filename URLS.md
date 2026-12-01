# 名片地址清单

> 本文件由 `tools/build-multicard.py` 自动生成，不要手改。

| 目录 | 姓名 | 网址 |
| --- | --- | --- |
| `(根)` | Sales Team | https://silas-ye.github.io/subendao/ |
| `gary` | Gary | https://silas-ye.github.io/subendao/gary/ |
| `iris` | Iris | https://silas-ye.github.io/subendao/iris/ |
| `aaron` | Aaron YANG | https://silas-ye.github.io/subendao/aaron/ |
| `kathy` | Kathy | https://silas-ye.github.io/subendao/kathy/ |

## 规则

- 目录名即网址，**发布后不要改名**；确需改名时，旧目录留一个跳转页指向新地址。
- slug 只允许小写字母、数字、连字符，2–30 位；`assets` `css` `js` `tools` `dist` 等为保留字。
- 子名片自动带 `noindex`，不会被搜索引擎收录；根名片可正常收录。
- 每张名片有独立的 Service Worker 缓存键 `card-<slug>-vX.Y.Z`，改一张不影响其他。
