# Accuracy test

Compares the tool's results with what a person sees on the same stores, and shows how often the tool is right.

## 1. Fill in the answers (about 10 minutes per store)

Open `accuracy/answers.csv` in Excel or Numbers. Each **column is a store** and each **row is a question**.

- Open the store yourself. Look at the homepage, one category page and two or three product pages.
- Type `yes` or `no`. **Leave the cell empty if you are not sure.**
- Put your name in the "checked by" row when you finish a store.
- **Do not look at the tool's report first.** It would influence your answers.
- Save as CSV, with the same name.

Columns marked "Claude draft" were filled in by AI from screenshots. Check them, correct them, and replace the name with yours.

To add a store, add a column with its full address. Choose stores of different kinds.

## 2. Scan the stores

```bash
npm run accuracy:scan
```

It visits one store at a time, with a rest in between, so 18 stores take about an hour. Finished stores are saved and skipped next time. If it says a store asked us to slow down, wait an hour and run the same command again.

To refresh one store, use part of its address:

```bash
STORE=nalgene npm run accuracy:scan
```

## 3. Compare

```bash
npm run accuracy
```

This takes seconds and visits no stores. It prints the result and saves it in `accuracy/report.md`.

| Word | Meaning |
| --- | --- |
| Correct | The tool agrees with you |
| Missed | You saw it, the tool did not |
| False alarm | The tool reported it, but it is not there |
| Not verified | The tool said it could not tell. Not counted as right or wrong |

## 4. Improve and repeat

Look under "Mistakes to look at", fix the most common one, and run step 3 again. Fixes to wording and tool names can be tested on saved pages. Fixes to which pages are opened need a new scan.

**Keep it honest:** set aside four or five stores that you never use for fixing. Their result is the fair figure to quote. A figure from stores the tool was tuned on will look too good. Do not quote any figure to clients until people have confirmed at least 15 stores.
