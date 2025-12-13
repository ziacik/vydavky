# Vydavky – pravidlá a import

- **Pravidlá**: používateľom definované pravidlá (poradím triedené) s textovými podmienkami, smerom (debit/credit) a rozsahom súm. Ak sú aktívne, nastavujú kategóriu, charakter (regular/irregular/extra) a pridávajú tagy. Ukladajú sa v localStorage.
- **Aplikácia pravidiel**: pri importe sa pravidlá aplikujú na nové transakcie (podľa poradia). Pravidlá rešpektujú `lockedFields` – polia zmenené používateľom (cez edit/bulk) sú uzamknuté a pravidlá ich neprepíšu. Tagy sa merge-ujú. Zo stránky „Pravidlá“ možno spustiť "Aplikovať na všetky".
- **Import**: CSV sa naparsuje, zobrazí sa náhľad + štatistiky (duplikáty, zásahy pravidiel). Import sa spustí až po potvrdení. Uloží sa import session (timestamp, súbor, počty) a nové transakcie.
- **Duplikáty**: transakcie sa deduplikujú stabilným fingerprintom (dátum, suma, mena, reference/description/rawDescription, protistrana, účet). Pri importe sa duplikáty preskočia; UI ukáže počet nových vs. duplicitných.
- **Opakovania**: jednoduchá heuristika v sekcii „Opakované“ hľadá transakcie s podobným popisom a sumou. Kandidátov možno premeniť na pravidlo (nastaví character=regular a tag navrhnutý z popisu/protistrany).
