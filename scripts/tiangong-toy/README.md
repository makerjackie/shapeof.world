# 天宫漫游的 B 站 Toy

主站和 Toy 都使用 [tiangong](../../src/components/experiences/worlds/tiangong/) 的场景、漫游、资料和界面。日常修改只改一处。Toy 在页面外另加站标、音乐开关、全屏、容器安全区和相册保存。代码在 `toy.js`，容器能力见 [Toy SDK](https://www.bilibili.com/toy/publish/sdk)。

装好仓库的 Node 依赖和 Python 3。按 [素材说明](../../src/components/experiences/worlds/tiangong/SOURCE.md) 在本地备齐版本化文件。另备一个只放有权使用的配乐 `music.m4a` 和站标 `mark.png` 的目录。在仓库根目录执行以下命令。

```sh
node scripts/tiangong-toy/build.mjs /path/to/branding
```

每次构建都在 `.local/tiangong-toy/` 下生成独立目录。输出网页、ZIP 和逐文件 SHA-256 清单。ZIP 根目录含 `index.html`。脚本检查必需文件、入口大小、压缩包大小和可解压性。该命令不上传任何内容。

三维贴图用相邻的脚本按需加载，兼容本地解压预览。相册以普通图片展示。UV 在构建时解压，应用端仍会核对舱段、网格和坐标。默认静音，SDK 不可用时保留普通图片下载。

核对两端的课堂视角、自由移动、进驻对照、四处 360° 和摄影。发布前在平台预览里检查横竖屏安全区。编译产物与外部媒体不纳入版本库。

Toy 遵守站内浏览要求。构建时从主站的 `record.js` 和 `rack-guide.js` 提取书目信息，设备和课堂按钮在当前画面打开出处卡片。原片链接和外部跳转仅用于主站。作者、许可与文献出处在图版和随包的纯文本署名中保留。添加新资料后要重新构建，缺少对应出处或运行时代码仍含外跳时构建会失败。上线前实际打开课堂出处、机柜依据、图片署名和摄影保存功能。
