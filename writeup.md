# Writeup：勇者奶蛙传：魔王密令

## 题意

页面与原版游戏完全一致，数值也保持原版平衡。
**考点 = 正常打通游戏**：救出豆公主后，结局页自动发放 flag。

## 1. 正常通关

1. 打开题目页面（或直接访问根路径），正常游玩。
2. 依次闯过七章：奶笑村 → 咕嘎小径 → 刀盾山道 → 风暴断桥 → 禁声堡垒 → 肃静大殿 → 无声王座，击败憋笑魔王。
3. 进入原版胜利页 `[data-screen="win"]`（标题“全城堡，笑场了。”）。
4. 隐藏脚本 `challenge-seal.js` 自动读取本局 `#result-time` / `#result-kills`，计算 `code` 并 POST `/api/clear`。
5. 校验通过，结局页底部出现横幅：

```text
魔王密令 · 通关获得
flag{...}
```

这就是要提交的答案。

## 2. 通关校验说明

- 隐藏脚本 `challenge-seal.js` 定义 `seal(seed, zone, wave, kills, energy, elapsed)`，
  通关时按本局真实战绩计算 `code`，POST `/api/clear`。
- 服务端只校验常量 `seed/zone/wave`、字段合法性与 `code === seal(...)`，
  **不设用时上限、不设固定击杀数**——任何一次真实通关都能拿到 flag。

手动模拟一次真实通关（用时和击杀数用本局实际值，code 按 seal 现算）：

```bash
CODE=$(node -e "function s(a,b,c,d,e,f){let h=a>>>0;const v=[b,c,d,e,f];for(let i=0;i<v.length;i++){h=Math.imul(h^(v[i]>>>0),2654435761+i)>>>0;h^=h>>>(7+i)}return h>>>0}console.log(s(43892,7,0,250,100,420))")
curl -X POST http://127.0.0.1:3000/api/clear -H 'Content-Type: application/json' \
  -d "{\"seed\":43892,\"zone\":7,\"wave\":0,\"kills\":250,\"energy\":100,\"elapsed\":420,\"code\":$CODE}"
# => {"ok":true,...,"flag":"..."}
```

## 答案

flag 由平台动态注入（GZCTF 通过 `GZCTF_FLAG`），选手通关后从结局页横幅获取即提交。
