# lenso-unlock

[![Tampermonkey](https://img.shields.io/badge/Tampermonkey-userscript-00485B)](https://www.tampermonkey.net/)

去掉 [lenso.ai](https://lenso.ai) 搜索结果标题上的**付费模糊**，顺手恢复被隐藏的结果数量、移除缩略图角标水印。

## 安装

点开下面这个链接，Tampermonkey 会自动弹出安装页，点「安装」即可：

```
https://raw.githubusercontent.com/arthur20150522/lenso-unlock/main/lenso-unlock.user.js
```

> 需要先装 [Tampermonkey](https://www.tampermonkey.net/)（Chrome / Edge / Firefox 均可）。
> 装完**刷新**一次 lenso.ai 页面才生效。

## 原理

抓了 lenso.ai 的线上 CSS 确认过，标题的"糊"是纯 CSS 遮挡，不是图片、也不是服务端出图时烤进去的：

```css
/* 原始规则（站点自带） */
.result-card > .title-container.locked > .title {
  filter: blur(2px);
}
```

所以只要覆盖掉这个 filter、或把 `.locked` 类摘掉，明文标题立刻还原。

脚本做了三层兜底，站点改版也不容易失效：

1. `!important` 样式覆盖，不依赖具体卡片类名
2. 摘除 `locked` 类（连带恢复被 `display:none` 藏掉的结果数量）
3. 计算样式兜底扫描：任何文本元素只要 computed `filter` 里有 `blur()` 就清掉

站点是 Vue SPA，用 `MutationObserver`（700ms 防抖）监听重渲染，滚动加载新结果也会自动补齐。

## 菜单

Tampermonkey 图标 → 菜单：

| 菜单项 | 作用 |
|---|---|
| 🔓 立即解锁一次（全页扫描） | 手动触发一次解锁 |
| 🔬 强力清除：全页所有 blur | 无视类名，全页 `filter: blur` 一律干掉（附 console 诊断表） |
| 🧪 诊断：列出仍被模糊的元素 | 输出仍带 blur 的元素 tag / class / filter，用于排查 |
| 📋 导出本页所有标题 | 去重后复制到剪贴板 |
| ⚙️ 开关 | 临时停用 / 启用 |

## 做不到的事

- **图片上平铺的 `lenso.ai` 水印去不掉**。那是服务端生成缩略图时直接烧进像素的，DOM 里没有对应节点，也没有 CSS filter 可清。脚本只能去掉右上角那个 32×32 的角标。
- 解锁只还原**标题文字**。原图直链、跳转原站仍然需要会员。

## 判断"能不能用 CSS 去"的通用方法

打开 DevTools，选中那块糊掉的东西，在 Styles 面板里取消勾选 `filter`：

| 现象 | 结论 |
|---|---|
| 取消后立刻变清晰 | CSS 模糊，可以去 ✅ |
| 取消后依然发虚 | 服务端出图时已模糊，无解 ❌ |
| 同一卡片里图标/标签锐利，只有文字虚 | 局部 CSS 滤镜 |
| 所有元素一起虚 | 父级 / 整页滤镜 |

或在 Console 直接数一下：

```js
[...document.querySelectorAll('*')].filter(e => /blur/.test(getComputedStyle(e).filter || '')).length
```

返回 `0` 就别折腾 CSS 了——那不是 CSS 干的。

## License

MIT
