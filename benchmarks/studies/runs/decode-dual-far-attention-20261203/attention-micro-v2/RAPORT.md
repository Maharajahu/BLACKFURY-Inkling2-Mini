# BLACKFURY Inkling2 Mini Beta D2 | Microteste de atenție globală la 128K

RTX 5090, un singur stream CUDA. Toți timpii de mai jos includ calculul atenției și combinarea parțialelor. Controlul este candidatul precedent cu blocurile KV recente procesate primele. Fiecare celulă compară direct acel control cu ruta aleasă, pe aceleași date și în același executabil. Timpii sunt mediane din 64 de comparații alternante, în două procese separate. Procentele sunt medianele reducerilor pereche.

| Poziții D2 | CodeAtlas, µs control → candidat | Reducere | JSON Lines, µs control → candidat | Reducere |
|---:|---:|---:|---:|---:|
| 2 | 231.55 → 207.98 | 10.18% | 197.78 → 188.23 | 4.80% |
| 3 | 232.77 → 220.75 | 5.16% | 232.06 → 219.85 | 5.30% |
| 4 | 233.11 → 208.98 | 10.36% | 232.58 → 190.21 | 18.22% |
| 5 | 233.92 → 211.91 | 9.46% | 233.44 → 196.14 | 16.03% |
| 6 | 248.48 → 213.79 | 13.92% | 225.33 → 196.10 | 12.95% |
| 7 | 249.49 → 216.66 | 13.15% | 226.24 → 197.31 | 12.75% |
| 8 | 250.84 → 214.70 | 14.45% | 238.15 → 202.30 | 15.02% |

Capturile native au șase poziții, la 130.848 și 129.024. Lățimile 2–5 folosesc rânduri din acele capturi. Lățimile 7–8 sunt ferestre construite cu rânduri Q distincte din ambele capturi. Pentru poziții mutate dincolo de conținutul cunoscut, am completat capătul KV folosind valori anterioare din același head. Aceste probe măsoară comportamentul kernelului pe geometriile respective.

## De unde a venit câștigul

Am redus independent opt bucăți ale contextului în aceeași lansare de combinare, păstrând ordinea reducerii fiecărei bucăți și ordinea finală. Am comparat organizarea blocurilor, numărul de fire, încărcările vectoriale și asincrone, partajarea scorurilor și împărțirea coloanelor de ieșire între warp-uri. Pentru cheile recente am testat separat citirea biasului relativ în memoria partajată. Selecția depinde de numărul de poziții D2.

La trei poziții, o rută rapidă pe ambele ferestre originale a regresat cu până la 10,36% la alte poziții. Varianta păstrată pentru această lățime a câștigat 640/640 de perechi în verificarea pe zece poziții. La șase poziții D2, câștigul a fost între 12,31% și 26,65% în comparațiile cu ferestre mutate și 640/640 de perechi câștigate. Distanța față de marginea ferestrei influențează câștigul. Traseul fiecărei decizii este în selecția pe poziții, reverificarea la trei poziții și ferestrele construite cu șapte și opt poziții.

## Paritate și dovezi

Am comparat parțialele FP32, maximele și sumele softmax, plus ieșirea BF16. Verificările se fac înainte și după replay CUDA Graph cu aceleași forme. Controlul negativ schimbă un bit. Configurațiile sunt testate pe GPU câte una. Probele Nsight Systems profilează doar executabilul de microtest și sunt separate de timpii din tabel. Rezultatele descriu această etapă și nu măsoară viteza în tok/s a modelului.

Configurațiile, hashurile, comparațiile, numărul de perechi câștigate și rezumatele Nsight sunt în receipt.json. Fișierele pereche și valorile brute sunt în samples. Motorul instalat și copia anterioară au rămas intacte.

## Comparație directă cu ruta originală

La șase poziții D2 am rulat și ruta de dinaintea reordonării blocurilor KV în același executabil cu ultimul candidat. Cele două capturi sunt native. Datele acestei comparații.

- CodeAtlas a trecut de la 281.17 la 213.55 µs, cu o reducere mediană pereche de 24.02% și 64/64 perechi câștigate.
- JSON Lines a trecut de la 276.82 la 195.99 µs, cu o reducere mediană pereche de 29.18% și 64/64 perechi câștigate.
