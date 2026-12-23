# UI-frissítés, 1. rész: animációs alap — megvalósítási terv

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.
>
> **Megjegyzés:** a megszokott, könnyített munkamenet szerint a terv
> közvetlenül, ebben a munkamenetben készül el, feladatonkénti külön
> review nélkül. Merge csak a négy rész végén.

**Goal:** Minden nyitás, zárás, oldalváltás, listaváltozás és mentés látható visszajelzést ad, az asztali kinézet változatlan marad.

**Architecture:** A nyitást és a zárást CSS viszi a Radix `data-state` attribútumai alapján, közös időértékekkel. Két apró segéd (`useLingering`, `Frozen`) gondoskodik róla, hogy a bezáródó ablak a zárás végéig a képernyőn maradjon, az utolsó tartalmával. A listák mozgását a `ListMotion` komponens végzi a Web Animations API-val; hogy minek kell mozognia, azt egy tiszta függvény dönti el.

**Tech Stack:** Next.js 16 (App Router), React 18, Tailwind 3 + `tailwindcss-animate`, Radix UI, react-hot-toast, vitest.

**Spec:** `docs/superpowers/specs/2026-12-23-ui-refresh-design.md`

## Állapot

Az 1–7. feladat kész. A 8. böngészős fele hátravan.

**6. feladat, bekötve:** fájlok, posztok (lomtár, jóváhagyás, hozzászólások), jegyzőkönyvek (lista, lomtár, napirend, mellékletek, résztvevők), szavazáslista, irányítópult, értesítések, feladatok (lista, kanban, backlog, hozzászólások, sprint- és címkekezelő), `ShareModal` és a három füle, `PostTagManagerModal`, `MinutesTagsPanel`, `PollOptionsEditor`, `GroupMembersTab`, `GroupRolesTab`, `AdminGroupsManager`, `AdminUsersManager`, `AdminOAuthClientsManager`, `UserGroupRolesAssignment`, `GroupRolesManager`.

**7. feladat:** kész — a fülek csúszó jelölője (`indicator={false}` kikapcsolással a `GroupTabsContainer`-nél), `PopOnChange` az értesítésharangon, az oldalsáv számlálóin és a kanban oszlopfejlécein, `FieldError` beúszása.

**8. feladat, hátravan:** a böngészős ellenőrzés. A típusellenőrzés, a tesztek és a lint a fenti állapotra lefutott (ezt a 8. feladat elején újra futtatjuk).

**Eltérések a tervtől:**
- Az oldalváltást az `instrumentation-client.ts` jelzi egy ablakeseménnyel; a `leavesPage` paraméterei: `(url, pathname, origin)`.
- A sorokat nem az `id` azonosítja, mert az minden válaszban más, hanem tartalmi kulcs (`stableKeys`).
- A folyamatban lévő műveleteket a `useBusyKeys` tartja nyilván, az újratöltést a `useReloadable`, a lapozott listákat a `useCursorList`.

## Global Constraints

- Nincs új npm csomag és nincs új backend végpont.
- Az asztali elrendezés és színvilág nem változik.
- Időértékek: gyors 120 ms, alap 180 ms, lassú 260 ms. Ablak nyitása 180 ms, zárása 120 ms.
- `prefers-reduced-motion: reduce` esetén nincs mozgás, a Web Animations API-t használó kódban sem.
- Minden új szöveg bekerül a `messages/hu.json` és a `messages/en.json` fájlba is.
- A lint nem jelezhet többet a kiinduló 32 hibánál és 17 figyelmeztetésnél.
- Amíg a 3000-es porton fut az app ebből a mappából, itt nem futhat `npm run build`.
- Commit csak külön kérésre készül.

## Review Focus

1. **Újranyitás zárás közben:** az ablak nyitva marad, a zárás időzítője nem veszi ki. (2. feladat)
2. **Csökkentett mozgás:** semmi nem mozog, és nem marad átlátszó elem. (5. feladat)
3. **Háttérben futó frissítés ugyanazokkal az elemekkel:** semmi nem animál. (5. feladat)
4. **Szűrés vagy keresés:** az előkerülő elemek nem látszanak újnak. (5. feladat)
5. **Sikertelen törlés:** az elhalványított sor visszakapja az eredeti kinézetét. (6. feladat)

---

### Task 1: Közös időértékek és javított stíluslap

**Files:**
- Modify: `app/globals.css`
- Test: `app/__tests__/globals-css.test.ts`

**Interfaces:**
- Produces (CSS-változók): `--motion-fast`, `--motion-base`, `--motion-slow`, `--ease-out`, `--ease-in`.
- Produces (osztályok): `.dialog-overlay`, `.dialog-content`, `.dropdown-content`, `.sheet-panel` (+ `.sheet-side` vagy `.sheet-full`), `.sidebar-overlay`, `.sidebar-sheet`; `.motion-fade-in`, `.motion-rise-in`, `.motion-pop`.
- Produces (attribútumok): `[data-motion-new]` (új elem kiemelése), `[data-busy='true']` (folyamatban lévő művelet).

- [x] Tesztek: `only uses animations that exist`, `hides only third-party widgets, never classes of the app`, `<osztály> closes with an animation of its own`.
- [x] Futtatás, bukik a `fadeIn` és a `[class*='floating']` miatt.
- [x] A stíluslap javítása: a `.table-row` és a `.toast` halott animációja törlődik, az elrejtő szabályból kikerülnek a `[class*=…]`, `[id*=…]` és `[style*=…]` minták.
- [x] Futtatás, átmegy.

### Task 2: Ablakok nyitása és zárása

**Files:**
- Create: `hooks/useLingering.ts`, `components/ui/Frozen.tsx`
- Modify: `components/ui/Modal.tsx`, `components/ui/ConfirmDialog.tsx`, `components/ui/SideSheet.tsx`, `components/groups/tasks/TaskFormModal.tsx`, `components/groups/tasks/TaskDetailModal.tsx`, `components/files/PreviewModal.tsx`, `components/layout/Sidebar.tsx`, `components/files/FileDetailSheet.tsx`, `components/files/FolderDetailSheet.tsx`, a naptár `EventViewModal.tsx` fájlja
- Test: `hooks/__tests__/useLingering.test.tsx`

**Interfaces:**
- Produces: `useLingering<T>(value: T | null | undefined | false, delay?: number): T | null`, amely bezárás után még `delay` ms-ig az utolsó értéket adja. Csak állapotot kaphat, minden rendernél újraépített objektumot nem.
- Produces: `<Frozen open={boolean}>`, amely `open={false}` mellett az utoljára kirajzolt tartalmat tartja meg.

- [x] Tesztek: `keeps the last value until the closing animation is over`, `stays open when it is reopened while closing`, `Frozen keeps the last content while closed`.
- [x] Futtatás, bukik.
- [x] A két segéd, majd az ablakok átállítása: középre igazítás `inset-0 m-auto h-fit` osztályokkal, `transform` nélkül.
- [x] Futtatás, átmegy.

### Task 3: Az azonnal eltűnő ablakok

**Files (Modify):** `components/dashboard/QuickActionsCard.tsx`, `components/dashboard/QuickCreateFlows.tsx`, `components/dashboard/UpcomingEventsCard.tsx`, `components/files/FilesFeed.tsx`, `components/groups/tasks/TaskClientWrapper.tsx`, `components/groups/minutes/{MinutesLifecycleActions,MinutesStateActions,MinutesVersionsPanel,ParticipantsPanel}.tsx`, `components/groups/minutes/editor/SlashCommandFlow.tsx`

**Interfaces:**
- Consumes: `useLingering` a 2. feladatból.

- [x] Ahol a szülő `{állapot && <Ablak open …/>}` formában rajzol, ott a feltétel `useLingering(állapot)`, az `open` pedig az eredeti állapot.
- [x] A meglévő tesztek átmennek.

### Task 4: Oldalváltás és folyamatjelző

**Files:**
- Create: `lib/navigation/progress.ts`, `hooks/useAppRouter.ts`, `hooks/usePageTransition.ts`, `components/layout/NavigationProgress.tsx`
- Modify: `components/layout/AppShell.tsx`, és ahol sorra kattintva lépünk tovább: `PostsFeed.tsx`, `FilesFeed.tsx`, `PollsListClient.tsx`, `InboxPanel.tsx`
- Test: `lib/navigation/__tests__/progress.test.ts`

**Interfaces:**
- Produces: `startNavigation()`, `finishNavigation()`, `subscribeNavigation(listener)`, `isNavigating()`.
- Produces: `leavesPage(link: {href: string; target?: string; download?: boolean}, currentUrl: string): boolean`.
- Produces: `useAppRouter()`, ugyanaz, mint a `useRouter()`, de a `push` és a `replace` elindítja a jelzőt.
- Produces: `usePageTransition(ref: RefObject<HTMLElement>)`.

- [x] Tesztek: a `leavesPage` igaz egy másik belső oldalra; hamis külső címre, `target="_blank"`-re, letöltésre, horgonyra és az aktuális oldalra. A jelző indul, leáll, és 8 másodperc után magától is leáll.
- [x] Futtatás, bukik; megvalósítás; futtatás, átmegy.

### Task 5: `ListMotion`

**Files:**
- Create: `lib/motion/reducedMotion.ts`, `lib/motion/planListMotion.ts`, `components/ui/ListMotion.tsx`
- Test: `lib/motion/__tests__/planListMotion.test.ts`, `components/ui/__tests__/ListMotion.test.tsx`

**Interfaces:**
- Produces: `prefersReducedMotion(): boolean`.
- Produces: `planListMotion(before: ReadonlyMap<string, Point>, after: ReadonlyMap<string, Point>): ListMotionPlan`, ahol `Point = {x: number; y: number}` és `ListMotionPlan = {kind: 'none' | 'appear' | 'replace' | 'update'; entered: string[]; left: string[]; moved: {id: string; dx: number; dy: number}[]}`.
- Produces: `<ListMotion as="ul" ids={string[]} scope={string}>`. A gyerekek DOM-eleme `data-motion-id` attribútumot kap. A `scope` a szűrők és az oldal kulcsa: ha változik, az elemek nem számítanak újnak.

- [x] `planListMotion` tesztek: azonos sorrend → `none`; üresből → `appear`; nincs közös elem → `replace`; törlés → `left` és a feljebb csúszó sorok `dy` értéke; beszúrás → `entered` és `moved`.
- [x] `ListMotion` tesztek: az új elem `data-motion-new` jelölést kap; az első rajzoláskor, `scope` váltáskor, háromnál több új elemnél és csökkentett mozgásnál nem.
- [x] Futtatás, bukik; megvalósítás; futtatás, átmegy.

### Task 6: Listák bekötése és a folyamatban lévő műveletek

**Files (Modify):** `components/ui/DataTable.tsx` (`rowKey?: (row: T) => string`, `scope?: string`), `components/files/{FileTable,FileGrid,FilesFeed,TrashView}.tsx`, `components/posts/PostsFeed.tsx`, `components/groups/tasks/{ListView,TaskClientWrapper}.tsx`, `components/groups/minutes/MinutesListClient.tsx`, `components/groups/polls/PollsListClient.tsx`, `components/notifications/InboxPanel.tsx`, `components/dashboard/{MyTasksCard,UpcomingEventsCard}.tsx`

**Interfaces:**
- Consumes: `ListMotion` az 5. feladatból.
- Produces: `EntryListProps.busyIds?: ReadonlySet<string>`; a folyamatban lévő sor `data-busy="true"`.

- [x] A listák frissítéskor nem ürülnek ki: a régi sorok az új válaszig láthatók maradnak.
- [x] Törlés, áthelyezés és csillagozás alatt a sor halvány, hiba esetén visszaáll.
- [x] A meglévő tesztek átmennek.

### Task 7: Visszajelzések

**Files (Modify):** `components/providers/AppProviders.tsx` (értesítések színe típusonként), `components/ui/Tabs.tsx` (átcsúszó jelölő), `components/ui/FieldError.tsx`, `components/layout/NotificationBell.tsx`, `components/layout/Sidebar.tsx`, `components/groups/tasks/TaskColumn.tsx`, `components/posts/PostsFeed.tsx` (váz a „Betöltés” szöveg helyett)
**Files (Create):** `hooks/useActiveIndicator.ts`, `components/ui/PopOnChange.tsx`

- [x] A siker zöld, a hiba piros, a töltés és az egyéb kék szegélyt kap.
- [x] A fülek jelölője átcsúszik; az egyedi stílusú füleknél (`GroupTabsContainer`) kikapcsolható: `indicator={false}`.
- [x] A számlálók értékváltáskor megmozdulnak, a mezőhibák beúsznak.

### Task 8: Ellenőrzés

- [ ] `npx tsc --noEmit`, a teljes tesztkészlet részekre bontva, lint három részben. Elvárt: 0 típushiba, minden teszt zöld, legfeljebb 32 hiba és 17 figyelmeztetés.
- [ ] Böngészőben, próbaadatokkal, 1280 és 390 px szélességen: ablak nyitása középen, zárás animálva, törölt sor eltűnése, új sor kiemelése, fülek, értesítések, csökkentett mozgás.
