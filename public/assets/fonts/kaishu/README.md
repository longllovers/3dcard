# 四类中文书写字体

| 选择 | 原字体 | 实际版本 | 上游 |
| --- | --- | --- | --- |
| 艺术体·小薇 | 站酷小薇 ZCOOL XiaoWei | 1.000 | https://github.com/googlefonts/zcool-xiaowei |
| 楷体·秋鸿（默认） | 演示秋鸿楷 Slideqiuhong | 1.000 | https://github.com/maoken-fonts/slidefont |
| 行书·志莽 | 志莽行书 Zhi Mang Xing | 2.001 | https://github.com/google/fonts/tree/main/ofl/zhimangxing |
| 行楷·夏行楷 | 演示夏行楷 Slidexiaxing | 1.000 | https://github.com/maoken-fonts/slidefont |

四款均依据 SIL Open Font License 1.1 分发，允许商业使用和网页嵌入；完整版权和许可保存在 LICENSE-art/kai/running/xingkai.txt。演示字体的授权仓库 README 记录了原作者对维护者的授权；中文许可、作者及贡献者声明也随包保留。英文手写体原有 OFL 许可继续保留。

2026-12-04 修改：离线子集化、转 WOFF2，并改内部名称为 Starlight Letter Art/Kai/Running/HandKai Common 或 Extended-N；保留原始非空字形轮廓，不合成粗体。秋鸿楷原版的“隹”（U+96B9）虽然有映射但没有笔画，衍生文件移除此空映射以启用系统字体补字；不替换用户文字。四款实际覆盖范围之外的生僻字亦使用系统 CJK 字体。

首页不加载这些字库。编辑时仅加载当前字体的基础字库（约 202–580 KiB），其他汉字按 256 个 Unicode 码点一页的静态分片加载，最大约 155 KiB。所有文件自托管，服务器不做实时字体生成。基础字库包含编辑器预设、示例祝福及标点；并非全部常用汉字都在基础包。sources.json 记录实际来源、版本、SHA-256、移除的空映射与每个文件尺寸。

构建：在项目根目录运行 `python scripts/build-writing-fonts.py output/fonts/four-style-sources`，需要 fonttools 和 brotli。开发源文件及下载记录位于 output/fonts/four-style-sources；源 TTF 不进入部署 ZIP。生成的内部名称、文件名哈希与 JSON 清单同步更新。
