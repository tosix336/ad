# GZCTF 部署说明（动态 flag）

本题已按 GZCTF **动态容器 + 动态 flag** 规范打包。每支队伍启动独立容器，flag 由平台通过 `GZCTF_FLAG` 环境变量注入，彼此不同。

## 1. 镜像内文件

```text
frog-ctf/
├── Dockerfile              # Node 20 Alpine，监听 80，ENTRYPOINT 处理动态 flag
├── docker-entrypoint.sh    # 读取 GZCTF_FLAG → 写入 /app/.flag → 清空环境变量 → 启动服务
├── .dockerignore
├── server.js               # 服务 + 通关发 flag 逻辑（/api/clear）
├── flag.txt                # 仅本地开发 fallback；entrypoint 在注入动态 flag 时会删除
├── public/                 # 原版游戏资源（未改动）
└── ...
```

动态 flag 读取优先级（见 `server.js` 的 `readFlag()`）：

1. `/app/.flag`（由 entrypoint 从 `GZCTF_FLAG` 写入）
2. 环境变量 `GZCTF_FLAG`
3. 环境变量 `FLAG`
4. `flag.txt`（本地开发）
5. 占位符

## 2. 构建镜像

在 `frog-ctf/` 目录下：

```bash
docker build -t naiwa-ctf:gzctf .
```

本地模拟 GZCTF 注入，验证动态 flag：

```bash
docker run -d -p 8080:80 -e GZCTF_FLAG='flag{team_a_test}' --name t1 naiwa-ctf:gzctf
docker run -d -p 8081:80 -e GZCTF_FLAG='flag{team_b_test}' --name t2 naiwa-ctf:gzctf
```

分别打通游戏（或调用 `/api/clear`），应得到各自不同的 flag。

## 3. GZCTF 平台配置

在比赛管理 → 题目管理 → 新建题目：

| 配置项 | 填写值 |
|---|---|
| 题目类型 | **动态容器** |
| 容器镜像 | `naiwa-ctf:gzctf`（本地构建）或推送到镜像仓库后的地址 |
| 内部端口 | **80** |
| 内存限制 | 256 MB 起（Node 静态服务，占用很低） |
| CPU 限制 | 0.5 核起 |
| 连接检查 | `http://127.0.0.1/`（可选） |
| **启用动态 Flag** | **必须勾选** |
| Flag 模版 | 见下 |

### Flag 模版建议

平台会按模版为每队生成 flag，并通过 `GZCTF_FLAG` 注入容器。可选：

- `flag{[GUID]}` → 每队随机 GUID，例如 `flag{1bab71b8-117f-4dea-a047-340b72101d7b}`
- `flag{naiwa_[TEAM_HASH]}` → 每队唯一哈希，主题相关
- `[LEET]flag{naiwa secret [TEAM_HASH]}` → 带 Leet 变换

> 说明：flag 的具体内容不影响解题。选手需通关游戏，结局页由 `/api/clear` 返回当前容器的 flag。

## 4. 解题与判分链路

1. 选手访问平台分配的容器地址，看到原版游戏。
2. **游戏数值保持原版平衡**，正常操作即可打通七章、击败憋笑魔王。
3. 进入原版胜利页（`[data-screen="win"]`），隐藏脚本 `challenge-seal.js` 用本局战绩请求 `/api/clear`，
   服务端返回**该容器注入的 flag**，结局页横幅显示。
4. 选手提交该 flag；GZCTF 用平台生成的对应值判分。

## 5. 安全设计

- entrypoint 把 `GZCTF_FLAG` 写入 `/app/.flag`（权限 444）后立即 `unset` 并置空环境变量，
  防止选手在容器内通过 `env` / `/proc/1/environ` 读取。
- 注入动态 flag 时，entrypoint 删除镜像内的静态 `flag.txt`，避免留下固定答案。
- `/api/clear` 不设用时/击杀数硬限制，任何一次真实通关都能领到当前容器的 flag。

## 6. 本地验证记录

- `GZCTF_FLAG=flag{team_A...}` 启动 → `/api/clear` 返回 A 的 flag；
- `GZCTF_FLAG=flag{team_B...}` 启动 → 返回 B 的 flag（各容器独立）；
- 仅存在 `/app/.flag` 运行时文件时，服务优先读取该文件（entrypoint 路径有效）；
- 首页不注入外部 analytics 脚本，纯离线可用。
