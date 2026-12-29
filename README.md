# GamesTech Search 0.3.2 – webes előzetes

A GamesTech saját Rust/WASM lekérdezéstervezővel és SQLite FTS5 adatbázissal, a böngészőben keres. Nem használ Google/Bing kereső-API-t, nem küldi a keresőkifejezéseket harmadik félnek. A webes terjesztés önálló, a teljes fejlesztési forrás privát.

**Források: 10 312 rekord hat domainről.**

- 109 rövidített Wikipédia-dokumentum, a Wikipédia szerkesztői, CC BY-SA 4.0, revízió és eredeti forrás minden találatnál.
- 80 magyar Wikidata-fogalomadat, Wikidata szerkesztők, CC0, pontos revízióval.
- 10 123 angol MDN webes dokumentációs cím- és kategóriaadat (nem teljes szöveg), Mozilla Contributors, [CC BY-SA 2.5](https://creativecommons.org/licenses/by-sa/2.5/), [hivatalos content-inventory](https://github.com/mdn/content-inventory) 0.2.20261229, [forráscommit](https://github.com/mdn/content/commit/b2fffe0449f6163d7fdb1d66e0169eab93b9c5f3). A frontmatter címeket és kategóriákat rendezett keresőmetaadatokká alakítottuk, az eredeti dokumentációs cím és forrásváltozat elérhető.

A korábbi 61 idegen nyelvű Wikipédia-részlethez jelölt magyar fordítás érhető el. Az MDN címadatai eredeti angol nyelvűek, nem állítunk nem létező fordítást. Ez nem teljes internetes kereső, a Common Crawl-felderítő hálózati hibája miatt még nem szolgáltatott ellenőrzött új találatot.

A 7 553 024 bájtos SQLite FTS5 index SHA-256: `bd2090ce2b8ffdd6861280ccc21e7c5094a1bb5500a718ed1d3dd8f4b1952129`. Az 1 610 927 bájtos gzip-adatot négy, legfeljebb 512 KiB-os részben szállítjuk; a manifestben darabonként és a kitömörített adatra is SHA-256 ellenőrzés van. Az új worker az `v032d/index/` ellenőrzött snapshotot nyitja meg; ha az nem tölthető be, a korábbi 189 rekordos, SHA-256-tal ellenőrzött 0.3.1 `index.sqlite3` példányra vált, a korlátozott keresést jól láthatóan jelzi.

Az SQLite és Rust-függőségek licencinformációi a `sqlite/` és `notices/` mappákban vannak. A böngészős kiadás GitHub Pages-en fut. Nincs feláras szolgáltatás vagy személyes számítógéptől való függés.


Az éles diagnosztika során az HTTP vezetékes és dekódolt mérete eltért; a javított, SHA-256-tal ellenőrzött adatfolyam ezt kezeli.

Az éles elkülönített kiadásban mind a 10 312 rekord betöltődött; a valós MDN találat és a magyar Adatbázis-fordítás keresése sikeres volt.
