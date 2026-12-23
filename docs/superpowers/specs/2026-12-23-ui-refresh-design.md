# UI-frissítés: animációk, mobil, billentyűzet és fájlkezelő — design

Dátum: 2026-12-23
Státusz: jóváhagyva

## Kontextus

Az asztali kinézet jó, ez marad. Ami hiányzik: a felület nem jelzi, hogy
történt valami, mobilon több funkció nem vagy csak nehezen érhető el, és
nincsenek meg a megszokott billentyűk és a Windowsból ismert
fájlkezelési apróságok.

Böngészőben, az app lefordított stíluslapjával mérve:

- A középre nyíló ablakok (`Modal`, `ConfirmDialog`) a nyitó animáció
  250 ms-a alatt a szélességük és a magasságuk felével eltolva
  látszanak, aztán a helyükre ugranak. Ok: a `contentShow` keyframe
  `transform`-ja felülírja a középre igazító `translate`-et.
- A `.table-row` animációja nem fut le, mert a `fadeIn` keyframe nem
  létezik.
- A `.table-floating-toolbar` (a posztszerkesztő táblázat-eszköztára)
  `display: none`, mert a külső widgeteket elrejtő szabály a
  `[class*='floating']` mintával ezt is eltalálja.

A kódból látszik:

- A `data-state='closed'` ablakok és menük animációja ki van kapcsolva.
- A `.page-content` animáció a megmaradó `<main>` elemen van, ezért csak
  az első betöltéskor fut.
- 1024 px alatt a kanban és az idővonal nem választható, pedig a
  `KanbanView` már tud vízszintesen lapozni.

## Célok

1. Minden nyitás, zárás, hozzáadás, törlés, áthelyezés és mentés adjon
   látható visszajelzést.
2. A mobilnézet (1024 px alatt) legyen egy kézzel is kényelmes.
3. Minden modulban ugyanazok a gyorsbillentyűk és ugyanaz a Tab-logika
   működjön.
4. A fájlkezelő úgy viselkedjen, ahogy a Windows Intéző után várnánk.

## Nem célok

- Az asztali elrendezés vagy a színvilág áttervezése.
- Új backend végpont. Mappát másolni ezért nem lehet.
- Világos téma.

## Megközelítések (animáció)

- **A) CSS és kevés saját kód (ezt választottuk).** A meglévő
  `tailwindcss-animate` és a Radix `data-state` attribútumai viszik a
  nyitást és a zárást. A listák mozgását egy kis, saját komponens
  számolja a Web Animations API-val. Nem nő a letöltés, és a meglévő
  komponensek maradnak.
- **B) `motion` csomag.** Kényelmesebb a listákhoz és a húzáshoz, de
  nagyobb letöltés, és minden ablakot és listát át kellene írni hozzá.
- **C) Csak CSS.** A legkisebb változás, de a React azonnal kiveszi a
  törölt elemet a DOM-ból, így az eltűnést nem lehetne megmutatni.

## Explicit döntések

- **Fájlok, egérrel:** egy kattintás kijelöl, a dupla kattintás megnyit.
  Ez felülírja a `2026-09-02-files-ui-interactions-design.md`
  egykattintásos megnyitását. Érintésnél marad az egy koppintás.
- **Új elem billentyűje az `N`.** A `Ctrl+N`, a `Ctrl+T` és a `Ctrl+W` a
  böngészőé, ezeket az oldal nem kapja meg.
- **A meglévő ablakokat bővítjük,** nem készülnek párhuzamos változatok.
- **Csökkentett mozgás:** ha a rendszerben be van kapcsolva
  (`prefers-reduced-motion`), nincs mozgás. A saját animációs kódnak ezt
  külön figyelnie kell, mert a CSS-szabály a Web Animations API-ra nem
  hat.

## 1. rész: animációs alap

- **Közös értékek:** gyors 120 ms, alap 180 ms, lassú 260 ms, közös
  gyorsulási görbékkel, CSS-változóként.
- **Ablakok:** `transform` nélküli középre igazítás. Nyitás 180 ms,
  zárás 120 ms. Záráskor a tartalom az utolsó állapotában marad, nem
  ürül ki a szemünk előtt.
- **Oldalsó panelek:** mobilon alulról, gépen jobbról jönnek, átlós
  mozgás nélkül. A mobilmenü zárása is animált.
- **Menük, tippek:** a zárás is animált.
- **Oldalváltás:** rövid áttűnés a fő tartalmon, az oldal
  újracsatolása nélkül, felül vékony folyamatjelzővel.
- **Listák:** az új elem beúszik és rövid időre kiemelődik, a törölt
  elem elhalványul, a többi a helyére csúszik.
- **Visszajelzések:** a siker, a hiba és a töltés értesítése eltérő
  színű. A fülek jelölője átcsúszik, a számlálók változáskor
  megmozdulnak, a mezőhibák beúsznak, a betöltött tartalom a váz
  helyére tűnik át.
- **Hibajavítás:** az elrejtő szabály csak a valódi külső widgetekre
  vonatkozzon.

## 2. rész: mobil

- Alsó menüsor 1024 px alatt: a leggyakoribb, jogosultság szerint szűrt
  modulok és egy „Továbbiak” gomb, amely a mostani menüt nyitja.
- Az ablakok telefonon alulról csúsznak be, és ujjal lehúzva zárhatók; a
  panel követi az ujjat.
- A kanban telefonon oszloponként lapozható. Hosszan nyomva húzható a
  kártya, így a görgetés megmarad.
- A szűrők egy gomb mögé kerülnek, az eszköztárak nem törnek több sorba.

## 3. rész: gyorsbillentyűk és Tab

- Egy közös gyorsbillentyű-réteg. Szövegmezőben csak a `Ctrl`-os
  kombinációk élnek.
- `Ctrl+K` gyorsugró (modulok, csoportok, műveletek), `Ctrl+S` mentés,
  `Ctrl+Enter` küldés, `N` új elem, `/` keresés, `?` a teljes lista,
  `Esc` bezárás.
- Egy lista egyetlen Tab-megálló, azon belül a nyilak, a `Home` és az
  `End` mozognak.
- „Ugrás a tartalomhoz” link, mindenhol látható fókuszkeret, bezárás
  után a fókusz visszatér az indító gombra.

## 4. rész: fájlkezelő

- Nyilak, `Home`, `End`, `Shift`+nyíl, szóköz, gépelésre ugrás.
- `Ctrl+C`, `Ctrl+X`, `Ctrl+V` (vágólapról beillesztett fájl feltöltése
  is), `Ctrl+Z` az áthelyezésre, átnevezésre és törlésre.
- `Backspace` egy szinttel feljebb, `Alt+Enter` részletek.
- Kijelölés húzott kerettel; üres területre kattintva megszűnik.
- Átnevezés helyben. A helyi menü a teljes kijelölésre hat, és mutatja a
  billentyűket.

## Ellenőrzés

- A tiszta logikához vitest egységteszt készül.
- A felületet böngészőben, próbaadatokkal nézzük meg 1280 és 390 px
  szélességen.
- Minden rész végén típusellenőrzés, a teljes tesztkészlet és lint fut.
  A lint a kezdéskor 32 hibát és 17 figyelmeztetést jelez, ennél több
  nem lehet.

## Sorrend

1, 2, 3, 4, mind a `feat/frontend-improvements` ágon. Minden rész saját
tervet kap a `docs/superpowers/plans` mappában, merge csak a végén.
