---
trigger: model_decision
description: 撰寫或產生 git commit 訊息時套用：Conventional Commits 繁中格式、type 定義與判斷順序。
paths:
  - '.agents/rules/commit-message.md'
  - '.agents/skills/commit-commands/**'
---

# Commit 訊息規範

> 適用端：Claude（`/commit-commands` 與 `.claude/rules/` 硬連結）、GitHub Copilot（`.vscode/settings.json` 的 commit 訊息產生設定）、Antigravity（workspace rules）讀取時。

只產出訊息，不執行 `git add`／`git commit` 或任何改動暫存區的指令。

## 格式

```text
type(scope): 繁中短描述

body：說明「為什麼」改（選填）

BREAKING CHANGE: 不相容變更說明（僅必要時）
```

- **標頭**：scope 用小寫英文，優先沿用近期歷史用字（如 `auth`、`user`、`org`、`class`、`routing`、`i18n`、`ui`、`api`、`store`）；變更跨多個區塊時省略 scope。描述以 50 字內為原則，結尾不加句號。
- **body**：與標頭空一行，繁中說明「為什麼」而非逐項列出「做了什麼」；必要時條列，每行約 72 字折行。
- **footer**：只有刪除 export、改動對外 API 或資料結構（如 `mock/db.json` 的鍵、全域型別宣告）等不相容變更，才在標頭的 `:` 前加 `!`（如 `feat(auth)!:`），並寫 `BREAKING CHANGE: <說明>`。

範例：

- `feat(class): 新增前台班級指派教師功能`
- `fix(auth): 修正記住帳號狀態未正確持久化問題`
- 帶 body：

  ```text
  refactor(routing): 重構路由守衛與權限驗證邏輯

  原先驗證分散在各頁面生命週期，容易造成重疊跳轉與競態問題：
  - 統一由路由守衛層檢查 token 與權限
  - 避免未授權請求發出後的 401 閃爍
  ```

## 判斷 type：有 Git Flow 分支依分支，沒有依 diff

分支符合 Git Flow 前綴 → type 由分支決定：

| 分支             | type    | scope 預設 |
| ---------------- | ------- | ---------- |
| `feature/<name>` | `feat`  | `<name>`   |
| `bugfix/<name>`  | `fix`   | `<name>`   |
| `hotfix/<name>`  | `fix`   | 依 diff    |
| `release/<ver>`  | `chore` | `release`  |
| `support/<name>` | `fix`   | 依 diff    |

- diff 性質明顯與分支不符（例：feature 分支上只改文件）時，仍用分支對應的 type，並附上依 diff 判斷的候選 type。
- hotfix 不等於破壞性變更，不自動加 `BREAKING CHANGE`。
- 其他分支（`master`、`main`、`develop`、`Dev_*` 等），或無法得知目前分支時 → 依下方 type 定義從 diff 判斷。

## type 定義

| type       | 用途                                                                                               |
| ---------- | -------------------------------------------------------------------------------------------------- |
| `feat`     | 新功能、新頁面、新區塊或元件（含新樣式）                                                           |
| `fix`      | 修正錯誤行為、破版、打包問題                                                                       |
| `docs`     | 只改文件：`docs/`、`README.md`、`.agents/`（skill、rules）                                         |
| `style`    | 只改原始碼排版、不影響行為（Prettier、縮排、空白）                                                 |
| `refactor` | 不改行為的結構調整，目的是可讀性／可維護性                                                         |
| `perf`     | 不改行為，目的是效能（更快、更輕）                                                                 |
| `test`     | 新增或修改測試                                                                                     |
| `build`    | 建置與相依：`vite.config.ts`、`tsconfig*.json`、`tailwind.config.ts`、`package.json`、依賴套件更新 |
| `ci`       | CI 平台設定，如 GitHub Actions、Azure Pipelines                                                    |
| `chore`    | 以上皆不符的雜項（`.gitignore`、編輯器設定、版本號等），不碰原始碼                                 |
| `revert`   | 還原先前的提交                                                                                     |

**判斷順序**：依序檢查 `revert` → `feat`／`fix` → `perf` → `refactor` → `style` → `docs` → `build` → `chore`，命中第一個即停；`chore` 只當最後退路，不拿來收容 `style`／`docs`。

- ⚠️ **`style` 不是指 CSS**：Tailwind／CSS／版面樣式的新增或修正屬於 `feat`／`fix`。
- `refactor` 與 `perf` 都不改行為，依主要目的二選一。
- sample 示範區依 diff 性質判斷，不另設 type。
- 同一次暫存混有多種性質時，以最主要的變更決定 type，其餘寫進 body。
