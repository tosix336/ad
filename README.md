# 勇者奶蛙传：魔王密令（CTF Web）

完全沿用原版游戏页面与资源，不换皮、不改数值。

## 题面

> 奶蛙要闯过七章、把憋笑魔王逗笑，才能救出豆公主。
> **通关的那一刻，结局页会自动发放魔王密令（flag）。**

## 考点

- 正常游玩，打通七章（本作关卡为原版平衡，正常可达）。
- 通关事件触发 flag 发放，无需分析 JS、无需改数值。

**不打字、不改数值也能通关**：游戏数值保持原版，正常操作即可打通并拿到 flag。

## 运行

环境：Node.js 18+，无第三方依赖。

```bash
cd frog-ctf
PORT=3000 node server.js     # 本地开发：默认端口 80，本地用 PORT 覆盖
```

flag 读取优先级：运行时文件 `.flag` > `GZCTF_FLAG` > `FLAG` > `flag.txt`。

**GZCTF 动态容器部署见 `GZCTF.md`**（已按 GZCTF 规范打包，Dockerfile + entrypoint 注入动态 flag，容器监听 80）。

```bash
FLAG='flag{your_flag_here}' PORT=3000 node server.js
```

## 实现要点

- `public/` 下的原版游戏文件（含 `index.html`、`assets/`）在磁盘上逐字节保留，未被改动。
- **服务端对游戏数值不做任何改动**：只把音频替换为内联 data URI（修复浏览器下载框问题）。
- 服务端在返回 `index.html` 时临时注入一行不可见脚本 `<script src="./challenge-seal.js" defer></script>`，
  它只在真实胜利画面出现时，用本局战绩向 `/api/clear` 领取并展示 flag，不改变任何画面或玩法。

## 通关判定

`/api/clear` 只校验： seed / zone / wave 常量正确、战绩字段为合法数值、`code === seal(seed, zone, wave, kills, energy, elapsed)`。
**不校验用时上限、不校验固定击杀数**——任何一次真实通关都应能拿到 flag。

## 文件结构

```text
frog-ctf/
├── server.js                  # 原版资源服务 + 注入逻辑 + /api/clear
├── flag.txt                   # 默认 flag
├── package.json
├── README.md
├── writeup.md                 # 解题过程（教练用）
├── GZCTF.md                   # GZCTF 动态容器部署
├── homage/                    # 早期自制版本备份（不部署）
└── public/
    ├── index.html             # 原版，未改动
    ├── challenge-seal.js      # 新增：通关自动领 flag
    └── assets/                # 原版全部 JS/CSS/webp/mp3/svg（未改动）
```

完整解题思路见 `writeup.md`。
