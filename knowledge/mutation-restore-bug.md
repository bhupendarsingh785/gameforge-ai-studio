# Mutation tool file dirty chhod deta tha — asli bug

Tareekh: 2026-12-23 | Source level: A

## Kaise pakda

Background me poora audit chalaya (Chromium ke saath). Nateeja:

```
45 PASS · 2 FAIL
❌ truthcheck (docs sach)   2 sach · 1 jhooth
❌ manifest + SHA256        BADLA  engine/physics.js
```

**`engine/physics.js` BADLA** — par maine use chhua bhi nahi tha.

## Root cause

`tools/mutate.js` har mutant ke liye:

```js
fs.writeFileSync(fp, mutated);          // file todo
try { ok = runTests(tests); }
finally { fs.writeFileSync(fp, orig); } // wapas likho
```

`finally` normally chalta hai. **Par agar poora process timeout se
maara jaye** (audit me 280s limit), to `finally` **kabhi chalta hi
nahi** — file **mutated** hi reh jaati hai.

Naapa: `<=` → `<` mutation `overlaps()` me baith gaya. Boxes ka
behaviour badal gaya, aur manifest ne pakda.

## Fix — safety net

```js
const _dirty = new Map();
function restoreAll() {
  for (const [f, o] of _dirty) fs.writeFileSync(f, o);
  _dirty.clear();
}
process.on('exit', restoreAll);
process.on('SIGINT',  () => { restoreAll(); process.exit(130); });
process.on('SIGTERM', () => { restoreAll(); process.exit(143); });
process.on('uncaughtException', (e) => { restoreAll(); process.exit(1); });
```

Plus restore ke baad **verify**:

```js
const back = fs.readFileSync(fp, 'utf8');
if (back !== orig) { fs.writeFileSync(fp, orig); }
```

## Verify — SIGTERM test

```bash
timeout -s TERM 4 node tools/mutate.js --file engine/ai/kalman.js --max 20
diff -q engine/ai/kalman.js /tmp/kalman-backup.js
```

```
✅ file intact (SIGTERM ke baad bhi)
git status --short engine/  ->  (khaali = clean)
```

## Sabak

**Self-modifying tool ka apna safety net chahiye.** Mutation testing
source file **likhta** hai — agar woh crash kare, source dirty reh
jaata hai. Yeh sabse khatarnak bug class hai: tool **success** dikhata
hai par system **corrupt** chhod deta hai.

Aur: **manifest ne pakda.** Bina SHA256 manifest ke, yeh mutated file
chup-chaap chali jaati aur kisi ko pata na chalta.

## Kya abhi bhi nahi

| cheez | halat |
|---|---|
| **Sandbox me mutation** | abhi asli files par, restore ke bharose |
| **Parallel mutation** | ek waqt me ek file |
| **Mutation timeout per-mutant** | nahi — poore run ka timeout |
