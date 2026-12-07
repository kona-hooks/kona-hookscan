# KONA HookScan (`Beta v0.1.0`) GitHub 开源与线上部署操作指南

> **主体隔离说明**：本仓库本地仅初始化了干净的 Git 历史（提交人：`JiangXi KONA Industrial Co., Ltd. <sales@kona-hooks.com>`），**未绑定也未推送到任何个人 GitHub 账号**。请使用你新注册的 **KONA 专属 GitHub 账号**按以下步骤操作（全程 `$0` 免费）。

---

## 第一步：在刚注册的 KONA GitHub 账号下新建 Public 仓库

1. 登录你新注册的 KONA GitHub 账号，点击右上角 **`+` → `New repository`**（或先建 `kona-fishing-hooks` 组织后再建仓库）：
   - **Repository name**：`kona-hookscan`
   - **Description**：`Pure-browser mobile fishing hook optical identifier & global ISO CR80 bank-card caliper (Beta v0.1.0) · 100% on-device CV, zero photo upload.`
   - **Visibility**：选择 **`Public`**（Free 账号即可免费启用 GitHub Pages）
   - 不要勾选 `Add a README file` / `.gitignore` / `License`（保持空仓库，直接用我们本地现成的即可）。

---

## 第二步：一键推送本仓库至 GitHub

如果新账号用户名或组织名就是 `kona-fishing-hooks`，直接运行：

```bash
cd ./kona-hookscan
git remote add origin https://github.com/kona-fishing-hooks/kona-hookscan.git
git push -u origin main
```

> 如果你的新用户名/组织名不是 `kona-fishing-hooks`（例如叫 `kona-hooks`），推送前先把 URL 中的 `kona-fishing-hooks` 换成你的实际用户名即可。

---

## 第三步：2 次点击免费上线在线 Beta（手机扫码即用）

仓库内已预置 `.github/workflows/pages.yml` 与 `.github/workflows/ci.yml`。推送完成后在 GitHub 仓库页：

1. 打开 **Settings → Pages → Build and deployment → Source**，选择 **`GitHub Actions`**。
2. 等待约 30–60 秒，**Actions** 标签出现绿勾后，全球手机和电脑即可通过免费 `HTTPS` 地址直接扫码打开使用并调起手机原生相机：
   - 示例地址：`https://<你的GitHub用户名>.github.io/kona-hookscan/`
   - 桌面端打开该地址时，左侧会自动生成对应在线网址的二维码，拿手机一扫就能开始拍照。

---

## 可选方案：同时挂回 KONA 官网域名

因为 `docs/` 是 **100% 纯静态文件（共约 2.3 MB，零后端代码、零上传接口）**，后续如需直接挂在官网下（例如 `https://www.konacn.com/tools/hookscan/`），只需把 `docs/` 目录里的文件原样传到官网对应静态目录即可，不额外占用服务器算力和硬盘。
