# BLACKFURY Inkling 2 Mini Beta D2 – atenția globală în decode

**Rezultat.** Pe continuarea CodeAtlas am măsurat 379,69 → 381,78 tok/s în două perechi, cu aceeași acceptare D2 (1.697/2.158 în 350 de runde). Pe JSON Lines am măsurat 247,50 → 247,71 tok/s, cu două perechi câștigate din patru. Am păstrat selecția după lățime drept candidat experimental.

Cele 20 de rulări ON/OFF au reprodus toate cele 2.048 de ID-uri și răspunsul buildului Beta nemodificat pentru aceeași cerere. Reluarea CodeAtlas de la poziția 129.024 începe o generare nouă: atât controlul, cât și candidatul diferă de filmarea originală la al 73-lea token din continuare. Paritate cu Beta.

Am păstrat cheile FP8 comprimate în memoria partajată și am mutat extinderea în registrele warp-urilor care fac efectiv calculul. Valorile și scalele provin din cache-ul original. Toate probele sunt pe un singur stream pe RTX 5090, cu DFlash2 activ.

## Microteste pe două capturi reale

Am extras Q, K, V, scalele, segmentele, pozițiile, tabela relativă, gate și sink din verificator. Cronometrele CUDA acoperă kernelul global și merge. Am comparat octet cu octet parțialele FP32, maximele și sumele pentru softmax și ieșirea finală BF16. Comparatorul a detectat diferența de un bit introdusă în test.

| Cerere | Poziție | Lățime | Control | Chei FP8 compacte, maximum 168 registre | Perechi câștigate |
|---|---:|---:|---:|---:|---:|
| CodeAtlas | 130.848 | 6 | 302,71 µs | 283,53 µs | 20/20 |
| JSON Lines | 129.024 | 6 | 290,49 µs | 278,45 µs | 20/20 |

Controlul folosește 243 registre per fir și 33.280 B de memorie partajată statică per bloc. Varianta compactă plafonată folosește 168 registre și 25.088 B, ceea ce permite trei blocuri rezidente în loc de două. Compilatorul raportează și spill în memoria locală. Accesul direct la K din memoria globală, împachetarea suplimentară a V, transpunerea în fragmente și blocurile cu mai puține fire au fost testate separat. Niciuna nu a depășit cea mai rapidă variantă pe ambele capturi.

## Ce se întâmplă în CUDA Graph

Capturile Nsight Systems urmăresc același interval al cererii JSON Lines. Kernelurile de merge de pe același stream identifică lățimea fiecărei verificări. Tabelul arată medianele kernelului global cu varianta compactă plafonată la toate lățimile.

| Poziții verificate | Lansări per braț | Control | Compact |
|---:|---:|---:|---:|
| 4 | 32 | 277,86 µs | 287,89 µs |
| 5 | 8 | 274,77 µs | 286,95 µs |
| 6 | 8 | 283,01 µs | 272,17 µs |
| 7 | 32 | 304,98 µs | 292,25 µs |

Timp total pe cele 80 de kerneluri: 22,976 → 22,916 ms. Date Nsight pe lățimi.

## Motor complet, 129.024 intrare + 2.048 ieșire

Fiecare braț pornește un proces nou, cu prompt necached. Timpul și puterea sunt măsurate separat de profilări. Comparațiile ON/OFF din fiecare tabel folosesc același executabil și aceeași bibliotecă. Completările native folosesc temperatura 1, seed 42 și thinking dezactivat. Timpii exclud clientul OMP și uneltele lui. Limita ferestrei este 131.072.

### JSON Lines, plafon unic pentru toate lățimile

| Rută | Decode median (tok/s) | Interval (tok/s) | ms/rundă D2 | Prefill (tok/s) | TTFT (s) | Putere decode (W) |
|---|---:|---:|---:|---:|---:|---:|
| OFF | 247,45 | 246,73–248,11 | 14,137 | 12.833 | 10,055 | 405,4 |
| ON | 246,89 | 245,28–248,23 | 14,155 | 12.847 | 10,044 | 408,5 |

Diferențe ON/OFF pe perechi: -0,88%, -0,16%, 0,05%, 0,01%.
8/8 rulări cu aceleași ID-uri și același răspuns final ca referința. Datele pe rulare.

### JSON Lines, kernel ales după lățime

Pentru o singură grupă de până la 16 perechi poziție/head folosim varianta fără plafonul strict de registre. Pentru două grupe folosim varianta cu trei blocuri rezidente. Prefill și drafter folosesc rutele originale.

| Rută | Decode median (tok/s) | Interval (tok/s) | ms/rundă D2 | Prefill (tok/s) | TTFT (s) | Putere decode (W) |
|---|---:|---:|---:|---:|---:|---:|
| OFF | 247,50 | 245,70–248,72 | 14,151 | 12.854 | 10,039 | 405,2 |
| ON | 247,71 | 246,11–248,13 | 14,078 | 12.830 | 10,057 | 406,2 |

Diferențe ON/OFF pe perechi: -0,24%, -0,12%, 0,29%, 0,17%.
8/8 rulări cu aceleași ID-uri și același răspuns final ca referința. Datele pe rulare.

### CodeAtlas, continuare nouă de 2.048 de tokeni de la poziția 129.024 a sesiunii de coding, selecție după lățime

| Rută | Decode median (tok/s) | Interval (tok/s) | ms/rundă D2 | Prefill (tok/s) | TTFT (s) | Putere decode (W) |
|---|---:|---:|---:|---:|---:|---:|
| OFF | 379,69 | 379,50–379,89 | 15,403 | 12.824 | 10,062 | 440,5 |
| ON | 381,78 | 381,50–382,05 | 15,319 | 12.827 | 10,059 | 442,2 |

Diferențe ON/OFF pe perechi: 0,57%, 0,53%.
4/4 rulări cu aceleași ID-uri și același răspuns final ca referința. Datele pe rulare.

0/4 rulări au reprodus și ultimele 2.048 de ID-uri din sesiunea originală OMP. Verificare separată.

## Contoare Nsight Compute pe captura CodeAtlas la șase poziții

| Contor | Control | Compact |
|---|---:|---:|
| Warp-uri active (%) | 16,00 | 23,56 |
| Stall la barieră (%) | 39,66 | 34,84 |
| Stall după încărcări lungi (%) | 26,93 | 39,45 |
| DRAM citit (MB zecimal) | 269,56 | 271,83 |
| DRAM scris (MB zecimal) | 6,22 | 8,29 |

## Reproducere

Patch pentru buildul izolat · Captură CodeAtlas · Microtest CodeAtlas · Microtest JSON Lines.
Buildul candidat și sursele sunt în width-engine/. În absența variabilei BF_COMPACT_ATTN_KEYS folosește ruta stock. Comutatorul ON este BF_COMPACT_ATTN_KEYS=1. Profilul Beta salvat a fost verificat prin hash.
