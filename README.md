# Secret Mission

Een sociaal partyspel voor op je telefoon. Iedereen krijgt stiekem een missie, voert die uit zonder betrapt te worden en probeert te raden wat de anderen van plan zijn. Aan het eind volgt een *Wrapped*-onthulling in de stijl van Spotify Wrapped.

Twee spelvormen:

- **Party mode** (3–20 spelers): iedereen heeft de hele avond missies, twee beschuldigingen per persoon, duo-missies waarbij partners niet weten dat ze gekoppeld zijn.
- **Quick rounds** (3–8 spelers, ideaal 4): korte rondes waarin één speler misschien een missie heeft, er misschien een afleider is, of helemaal niemand. Iedereen mag per ronde één keer beschuldigen. Optionele drinkregels.

## Techniek

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS 4, Framer Motion, Lucide-iconen, QR-codes via `qrcode.react`.
- **Backend:** Supabase: PostgreSQL, anonieme authenticatie, Realtime, Row Level Security.
- **Alle spelregels draaien op de server** als PostgreSQL-functies (`supabase/migrations`). De app schrijft nooit rechtstreeks naar tabellen; elke actie gaat via een functie die controleert wie je bent en of het mag. Missies van anderen, rondes-rollen en duo-koppelingen zijn tot het einde van het spel onleesbaar, ook als iemand zelf de database probeert te bevragen.

```
src/app            schermen: start, aanmaken, deelnemen, spel, wrapped, profiel, admin
src/components     ontwerp-onderdelen en de spelschermen (lobby, party, quick, einde)
src/hooks          useGameState: live spelstatus (Realtime + polling als vangnet)
supabase/migrations  schema, beveiliging, spellogica, startset missies
tests              database-tests (spelregels + beveiliging)
scripts            lokale testomgeving en end-to-end test
```

## Online zetten (stap voor stap)

### 1. Supabase-project
1. Maak een gratis project op [supabase.com](https://supabase.com).
2. Ga naar **Authentication → Sign In / Providers** en zet **Allow anonymous sign-ins** aan. Spelers hoeven dan geen account te maken; hun telefoon onthoudt wie ze zijn.
3. Zet de database klaar. Kies één manier:
   - **Via de SQL Editor (zonder installatie):** open in Supabase de **SQL Editor** en voer de bestanden uit `supabase/migrations/` één voor één uit, in volgorde van de bestandsnaam. Bestaat je project al? Voer dan alleen de nieuwe bestanden uit (bijvoorbeeld `20261203000001_accusation_guess.sql`).
   - **Via de Supabase CLI:** `npx supabase login`, `npx supabase link --project-ref <jouw-project-ref>`, daarna `npx supabase db push`.
4. Kopieer onder **Project Settings → API** de *Project URL* en de *anon public key*.

### 2. App publiceren op Vercel
1. Zet deze map in een GitHub-repository en importeer die op [vercel.com](https://vercel.com).
2. Voeg bij **Environment Variables** toe:
   - `NEXT_PUBLIC_SUPABASE_URL` = je Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = je anon public key
3. Deploy. Klaar: de QR-code in de lobby wijst automatisch naar je eigen domein.

### 3. Jezelf missiebeheerder maken
Open de app één keer (dan krijg je een profiel). Zoek in Supabase onder **Authentication → Users** je gebruikers-ID en voer in de SQL Editor uit:

```sql
update public.profiles set is_admin = true where id = 'JOUW-USER-ID';
```

Daarna zie je op **My stats** een link naar **Missions**, waar je missies en duo-paren toevoegt, aanpast en uitzet zonder code te wijzigen.

## Lokaal draaien

```bash
npm install
cp .env.example .env.local   # vul je Supabase-gegevens in
npm run dev                   # http://localhost:3000
```

Om op je telefoon te testen in hetzelfde wifi-netwerk: `npm run dev -- -H 0.0.0.0` en open `http://<ip-van-je-laptop>:3000`.

## Tests

- `npm test`: 36 database-tests tegen een lokale PostgreSQL met dezelfde rollen als Supabase. Ze dekken aanmaken, deelnemen, dubbele deelname, starten, missieverdeling, duo-missies, gelijktijdige acties, XP die maar één keer wordt toegekend, beschuldigingen (goed, fout, limieten, tegelijk), hostrechten, einde spel, Wrapped, quick rounds, en dat spelers andermans missies op geen enkele manier kunnen lezen of tabellen kunnen aanpassen.
- `npm run test:e2e`: speelt met vier "telefoons" een volledig party-spel en met drie een quick-rounds-spel door de echte interface.

Lokale testdatabase (voor ontwikkelaars, zonder Docker): `scripts/local-db-reset.sh` maakt een database met een minimale Supabase-nabootsing (`supabase/local/00_supabase_shim.sql`, nooit op een echt project uitvoeren) en draait alle migraties. `scripts/local-stack.sh` start PostgREST en een kleine gateway (`scripts/local-gateway.mjs`) die Supabase's REST- en anonieme inlog-endpoints nabootst.

## Spelregels in het kort

**Party mode**
- Iedereen (ook de host) krijgt één missie bij de start, nooit dezelfde als een ander.
- *Missies per speler* bepaalt hoeveel missies je die avond maximaal kunt afronden of kwijtraken. Na een geslaagde missie krijg je de volgende, tot je limiet bereikt is.
- Twee beschuldigingen per spel. Bij een beschuldiging typ je wat je denkt dat iemands missie is; de beschuldigde leest je gok en bevestigt eerlijk met ja of nee. Goed geraden: +75 XP en jij ziet hun missie; zij krijgen een nieuwe (als dat aanstaat). Fout: poging weg, geheim blijft geheim.
- Duo-missies (vanaf 4 spelers): twee gekoppelde missies, partners weten het niet. Lukt het beiden, dan krijgen ze allebei bonus-XP. De koppeling wordt pas in de Wrapped onthuld.
- Buiten testmodus kun je een missie pas na een minuut als voltooid markeren, tegen per ongeluk tikken en valsspelen.

**Quick rounds**
- Elke ronde: ~80% kans op een agent (kiest zelf een makkelijke of moeilijke missie), ~30% kans op een afleider die verdacht moet doen, en soms niemand.
- Iedereen mag per ronde één persoon beschuldigen, met een getypte gok van diens missie. De beschuldigde ziet de gok meteen en antwoordt eerlijk met ja of nee. Alleen een bevestigde gok op de agent telt als betrapt; een onbeantwoorde beschuldiging vervalt aan het eind van de ronde.
- Uitslag per ronde: betrapte agent drinkt 4 slokken, ontsnapte agent laat de rest 2 slokken drinken en scoort XP, foute beschuldiging kost 2 slokken, wie de afleider beschuldigt geeft die 2 slokken om uit te delen. Drinkregels kunnen uit.

## Bekende beperkingen

- Realtime is in de lokale testomgeving niet nagebootst; de app valt dan automatisch terug op elke 2,5 seconden verversen. Op Supabase werkt Realtime gewoon (de migratie zet de juiste tabel in de publicatie).
- Spelers zijn anoniem per apparaat/browser. Wie zijn browsergegevens wist of van telefoon wisselt, is een nieuwe speler (een lopend spel opnieuw joinen kan alleen in de lobby).
- De interface is er in het Nederlands en Engels (`src/lib/i18n.ts`, teksten in `i18n-nl.ts`). De taal volgt de telefoon en is te wisselen met de NL/EN-knop. Missies staan in het Engels in de database; de Nederlandse teksten van de startset staan in `src/lib/missions-nl.ts`. Missies die je later via het beheerscherm toevoegt, verschijnen in het Engels tot je ze daar toevoegt.
- Levels, titels en badges zijn er (profielpagina); seizoenen en groepsranglijsten zijn voorbereid in het datamodel maar nog niet gebouwd.
