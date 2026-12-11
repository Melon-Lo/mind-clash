---
name: commit-commands
description: 讀取已暫存變更與目前分支，依 `.agents/rules/commit-message.md` 產生繁中 commit 訊息草稿。不執行 add／commit。
---

# Commit 訊息草稿

使用方式：使用者先自行 `git add` 要提交的檔案 → 呼叫 `/commit-commands` → 取得草稿後由使用者自行 `git commit`。

規範（格式、分支→type 對應、type 定義、判斷順序）一律以 `.agents/rules/commit-message.md` 為準；本檔只定義執行流程。

## 0. 紅線（優先於本檔其他內容）

- 只可執行下列三道唯讀指令，各跑一次、不串接、不另加其他指令：`git status`、`git diff --staged`、`git log --format=%s -10`。
- 嚴禁 `git add`、`git commit`，以及任何會改動暫存區或提交的指令（`git restore --staged`、`git reset`、`git stash` 等）——判斷依據是「這道指令會不會改動暫存區或提交」，不是「有沒有列在清單裡」。
- 暫存與提交一律由使用者執行；本 skill 只產出訊息草稿，不拆分、不代為暫存。

## 1. 檢視變更

1. Read `.agents/rules/commit-message.md`。
2. `git status`（完整格式，不加 `-s`）一次取得三件事：
   - 首行 `On branch <分支>`：目前分支，供第 2 節判斷 type。
   - merge 狀態：出現 `You have unmerged paths` 或 `All conflicts fixed but you are still merging` 代表 merge 進行中，建議沿用 Git 預設的 merge 訊息，到此結束。
   - 暫存區：沒有 `Changes to be committed` 區段＝暫存區為空，停止並提醒使用者先 `git add` 要提交的檔案；**不得改用未暫存的 diff 代替**。
3. `git diff --staged`：一次讀完整實際內容（不先跑 `--stat`、不分路徑多次讀取）。
4. `git log --format=%s -10`：參考近期 scope 用字。

## 2. 判斷 type

1. 分支前綴接 Git Flow 預設：`feature/`、`bugfix/`、`hotfix/`、`release/`、`support/`（不讀 `git config`）。
2. 依 rule 檔「判斷 type」與「type 定義」兩節決定 type 與 scope。

## 3. 訊息格式

依 rule 檔「格式」一節。

## 4. 輸出

1. 判斷依據（一行）：目前分支、type 依分支或依 diff 決定、scope 來源。
2. 一個程式碼區塊放完整訊息，方便使用者直接複製。
3. 不懂空猜測：type 或 scope 判斷不了時，列兩三個選項讓使用者選。
