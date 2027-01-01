# GamesTech Search – független szerveroldali kereső

[Élő keresőfelület](https://hutoczky.github.io/GamesTech-Search-Web/)

A felület GitHub Pages-en, az önálló szerveroldali kereső API külön Netlify Free projektben működik. A böngésző nem tölti le a keresőadatbázist. A négy mintatéma forgatható interaktív 3D bemutató, nem keresőkifejezés.

## Saját index és források

Az aktuális, tényleges rekord- és domainszámot az élő felület szerveroldali indexstatisztikája mutatja. A saját index MDN cím- és kategóriaadatokat (Mozilla Contributors, [CC BY-SA 2.5](https://creativecommons.org/licenses/by-sa/2.5/), forráscommit b2fffe0449f6163d7fdb1d66e0169eab93b9c5f3), Wikipédia-részleteket ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)), Wikidata CC0 rekordokat, ellenőrzött hivatalos kezdőlapokat és 60 053 Mwmbl 2026-12-01-i történeti cím/URL-jelöltet ([CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)) tartalmaz. A 61 szerkesztett magyar fordítás megmaradt.

A GitHub-hostolt független domainfelderítés ellenőrzött HTTPS-kezdőlapokat és tényszerű metaadatokat gyűjt a Common Crawl Web Graph történeti domainjelöltjeiből. A robots-szabályokat tiszteletben tartva naponta legfeljebb 1200 domain ellenőrzését indítja. A történeti jelölt nem ellenőrzött élő oldal, a saját index nem a teljes internet és nem a Google indexe.

## Egyetlen találati lista

Alapértelmezésben az élő külső keresés be van kapcsolva, a keresőmező mellett kikapcsolható. Csak kifejezett, jogosult kereséskor küld a szerver keresőkifejezést a Mwmbl külső indexhez. Ha a saját és a Mwmbl találatokból összesen háromnál kevesebb egyedi találat érkezik, és az adatvédelmi és kvótaellenőrzés engedi, a szerver a FreeSerp Global külső indexet is megkérdezheti. A külső találatok jelölt forrással ugyanabban a listában jelennek meg; nem minősülnek az oldal élő elérhetőségének független ellenőrzésének.

Külső szolgáltatói adatkezelésre a szolgáltatók saját feltételei vonatkoznak. A szerver külön, havonta legfeljebb 900 Mwmbl- és 300 FreeSerp-lekérdezést engedő védelemmel működik. Külső hiba esetén a már elérhető saját találatok megmaradnak; nincs fizetett rangsorolás vagy előresorolás.

Aktuális felületi kiadás: v-verified-freeserp-r4/
