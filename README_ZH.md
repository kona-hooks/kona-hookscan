# KONA HookScan (`Beta v0.1.0`) 中文说明

**100% 纯浏览器端钓鱼钩照片识别与全球银行卡光学标尺工具**  
由 [**JiangXi KONA Industrial Co., Ltd.**](https://www.konacn.com/) 开源维护

---

<!-- KONA-MEDIA-SHOWCASE -->
## 在线界面预览与实操演示视频

[![观看 KONA-10 HookScan 拍照测钩与 118 款型号识别演示](assets/video-demo-poster.png)](https://youtube.com/shorts/Y_QYfgjltnk)

> **演示视频**：[YouTube Shorts 观看 ↗](https://youtube.com/shorts/Y_QYfgjltnk) ｜ [官网直连 MP4 观看（无需翻墙）↗](https://www.konacn.com/assets/shorts2026/kona10-hookscan-photo-caliper.mp4)

| 桌面端界面（`1280×720`） | 手机端拍照识别界面（`390×844`） |
| :---: | :---: |
| ![桌面端预览](assets/preview-desktop.png) | <img src="assets/preview-mobile.png" alt="手机端预览" width="240" /> |


## 核心特性

1. **零上传 · 隐私安全**：所有图像处理和轮廓比对均在用户手机或电脑浏览器内存中完成（约 `15–50 ms`），**无任何后台上传接口，不保存任何客户照片**。
2. **双模式切换**：
   - **`Measure + Match (Card)`（放卡测毫米 + 认型号）**：只需在白纸旁任意角度平放一张**标准银行卡 / 门禁卡 / KONA CR80 名片校准尺（全球统一 `85.6 × 54.0 mm`）**（可背面朝上保护隐私），即可旋转拟合卡片四边并测量鱼钩总长、门宽、预估钩门距与线径等级。
   - **`Quick Match (No Card)`（免放卡极速认款）**：单拍白纸上的鱼钩即可直接匹配 KONA 型号，零参照物门槛。
3. **手机端现场抗阴影**：支持手指拖拽 **`Crop ROI`** 隔离桌面木纹边框，内置 `Auto Shadow-Fix` 2D 积分图自适应阈值抑制台灯斜向阴影。
4. **覆盖 118 款 KONA 真实现货型号**：涵盖海水/章鱼钩（65）、路亚/EWG/铁板钩（31）、淡水鲤鱼钩（6）、三本/双钩（6）、圆弧钩（5）、直眼单钩（3）、飞蝇钩（2）。

---

## 本地运行与测试

```bash
# 本地静态预览
python3 -m http.server 8765 -d docs

# 运行仓库校验脚本
node tests/validate_release.mjs
```

- 工厂补拍与桌面摆拍 3 条准则详见 [`FACTORY_SHOOT_GUIDE_ZH.md`](FACTORY_SHOOT_GUIDE_ZH.md)。
- 注册好 KONA 独立 GitHub 账号后的推送及 GitHub Pages 上线指引详见 [`GITHUB_PUBLISH_GUIDE_ZH.md`](GITHUB_PUBLISH_GUIDE_ZH.md)。
