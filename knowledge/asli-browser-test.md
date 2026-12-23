# Asli browser me test — 4 bug jo 628 unit test ne nahi pakde

Tareekh: 2026-12-23 | Source level: A (khud naapa, asli Chrome)

## Kyun

628 test pass the. Par kisi ne **asli browser me game nahi chalaya**.
Screenshot liya to pata chala — 4 asli bug the.

## Tool — `tools/browser_check.js`

Puppeteer + asli Chromium. Page zinda rehta hai, input simulate hota hai,
state padha jaata hai, screenshot liya jaata hai.

```
node tools/browser_check.js --shots /tmp/shots
  ✅ game load hua
  ✅ loop chalta hai (fps>0)      60 fps
  ✅ input chalta hai (right)     x 2.0 → 4.7
  ✅ jump chalta hai              vy=-5.8
  ✅ dushman hile                 1 dushman
  ✅ GOAP hunter chala            x=29.0
  ✅ hunter ne plan banaya        shoot
  ✅ coin collect hua             2/8
  ✅ koi page error nahi
```

Audit me juda — `asli browser me game`.

## 4 ASLI BUG

### 1. Headless screenshot se galat naap

`chromium --headless --screenshot` **ek hi frame** leta hai — rAF nahi
chalta. Isliye screenshot me **"0 fps"** dikha.

Maine socha game loop toota hai. **Nahi** — asli browser me 60 fps.
**Naap ka tareeka galat tha, game nahi.** Puppeteer chahiye.

### 2. `hunter.plan.map is not a function`

Debug hook me `plan` ko array samajh kar `.map()` chalaya. Par
`Brain.next()` **ek Action object** deta hai, array nahi.

### 3. `h.plan.length` — hunter hamesha frozen

```js
if (h.plan && h.plan.length) { ... }   // ❌ Action me .length nahi
```

Poora movement block skip ho jaata tha. Hunter **x=6 par khada** rehta
tha, chahe plan sahi ho. Screenshot me dikha.

### 4. `walk_to_gun` ka precondition galat

`{hasGun: false}` tha. Gun ke paas pahunchne par bhi action "applicable"
rehta (effect pehle se sach), planner use no-op samajh kar atak jaata,
aur `grab` kabhi nahi chalta.

**Fix:** `{hasGun: false, gunFar: true}` — ab `grab` chalta hai.

```
pehle: hunter x=6.0, plan=null (frozen)
baad:  hunter x=29.0, gun=true, plan=shoot
```

### 5. Jeet galat waqt par (screenshot ne pakda)

Screenshot me **"Jeet gaye!"** dikha jabki **2/8 coin** hi mile the.
Goal par pahunchte hi jeet ho jaati thi — coin ki parwah nahi.

Genre spec `collect_all` kehta hai. **Fix:** coin bache hain to
"Ruko! 6 coin abhi baaki hain" dikhta hai, jeet nahi.

## Sabse bada sabak

**Test pass hona ≠ cheez chalna.** 628 unit test logic check karte hain.
Asli browser render, input, timing, aur UI check karta hai. Dono chahiye.

Aur: **screenshot dekhna zaroori hai.** "Jeet gaye" + "2/8 coin" ek
nazar me hi pakad me aata hai — koi assertion nahi pakadta.

## Kya abhi bhi nahi — saach

| cheez | halat |
|---|---|
| **robot-lab browser me** | nahi chalaya — sirf demo |
| **mobile viewport** | nahi — sirf 800x600 |
| **touch input** | nahi — sirf keyboard |
| **audio** | mute kiya, suna nahi |
| **performance** | 60 fps desktop par, phone par nahi |

## Kya pakka, kya nahi

- **Pakka:** 9/9 check asli Chrome me pass
- **Pakka:** 4 bug the, teeno fix hue, screenshot se verify
- **Nahi pakka:** mobile/phone par kaisa chalega
- **Verify nahi hua:** audio suna nahi
