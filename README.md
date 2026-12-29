# GamesTech Search – webes előzetes (0.3.0)

Önálló, magyar nyelvű kereső. A böngészőben futó Rust/WebAssembly lekérdezéstervező és SQLite FTS5 a saját, forrásjelölt indexből ad valódi találatokat. Nem küld lekérdezést a Google-nek, a Bingnek vagy egy külső keresési API-nak.

**Kezdőindex:** 109 ténylegesen gyűjtött Wikipédia-dokumentumrészlet, 4 nyelvi domain; magyar eredeti és 61 jelölt magyar fordítás. E kiadás a publikált index határain belül keres. Nem általános live web-lefedettség, nem teljes internetes kereső, és a Google-lal szembeni elsőség nem mért. A forráslinkek és revíziószámok visszakövethetők. Az indexet külön ellenőrzött kiadások frissítik; a látogató böngészője nem jár be tetszőleges oldalakat.

A [Wikipédia szerkesztőinek](https://www.wikipedia.org/) rövidített részletei és fordításai a [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) licenc alatt használhatók. A találat eredeti forrása és revíziója a felületen megnyitható. A program függőségi licencei a `notices/` és `sqlite/LICENSE.md` alatt olvashatók. A publikus repozitórium csak a kész webes terjesztést tartalmazza; a teljes fejlesztési forrásprojekt külön és privát.

Nem tárolunk keresési naplókat; maga a keresés a böngészőben fut. A GitHub Pages szolgáltatás saját adatkezelési feltételei ettől függetlenül érvényesek.
