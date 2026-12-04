# Inkling 2 Mini Beta D2 pe RTX 5090, verificarea la 128K

Pe candidatul experimental care a livrat 271,75 tok/s în conversația OMP, verificarea cu modelul principal consumă aproximativ 89% din timpul de decode pe ambele cereri. Varianta testată pentru proiecția gate/up a păstrat ieșirea exactă în microteste și a crescut latența. Autotunerul a respins-o.

## Timp pe model

Un singur stream, temperatura 1, seed 42, DFlash2 și CUDA Graphs. Comenzile, hashurile executabilului și bibliotecii încărcate și hashul cererii sunt în fișierele setup.json. Rulările cu cronometre interne au fost separate de capturile Nsight. „Altele” este diferența dintre durata de decode raportată de motor și suma intervalelor native de propunere și verificare.

| Cerere | Intrare + ieșire | Runde D2 | Decode total | Propunere | Verificare | Altele |
|---|---:|---:|---:|---:|---:|---:|
| OMP xhigh | 121.910 + 9.162 | 2.357 | 33,972 s | 3,324 s | 30,355 s (89,35%) | 0,293 s |
| CodeAtlas | 129.024 + 2.048 | 346 | 5,380 s | 0,507 s | 4,833 s (89,83%) | 0,040 s |

Numărul de tokeni livrați în rundele speculative este cu unu mai mic decât ieșirea totală. Primul token este produs de prefill. Toate rundele au câte un eveniment de propunere și de verificare. Am comparat răspunsurile cu referințele originale. Pe OMP au coincis toate ID-urile, octeții vizibili și cei de raționament, absența apelurilor de unelte și motivul opririi. CodeAtlas a reprodus toate ID-urile și întregul câmp choices. În prima încercare OMP, verificatorul a tratat două colecții goale reprezentate diferit ca distincte. Tabelul folosește repetarea după corectarea acelei verificări. OMP · CodeAtlas

## Ferestrele Nsight Systems după poziția 130.880

Fiecare fereastră acoperă șase runde complete ale aceluiași proces, delimitate de lansările begin_coupled_block. Intervalele sunt tăiate la marginile ferestrei. Timpul în care se suprapun familii diferite este contabilizat separat. Coloanele de mai jos arată timpul exclusiv al fiecărei familii pe rundă în captură. Câmpurile fără acoperire nu sunt atribuite automat unei pauze GPU sau CPU. Aceste durate profilate nu pot fi extrapolate la toate rundele native.

| Cerere | Gate/up FP4 | Atenție globală | Down FP4 | Întreaga rundă în captură |
|---|---:|---:|---:|---:|
| OMP | 2,548 ms | 2,366 ms | 1,353 ms | 18,101 ms |
| CodeAtlas | 2,568 ms | 2,267 ms | 1,361 ms | 18,201 ms |

Gate/up FP4 este familia de kerneluri individuală cu cel mai mare timp exclusiv în ambele ferestre. Specializarea MXFP8 a fost identificată separat din simbolul complet. OMP · CodeAtlas

## Un singur candidat pentru gate/up

Am codificat activările E2M1 pentru produse întregi semnate de opt biți. Kernelul însumează câte opt produse cu două instrucțiuni DP4A și aplică scalele înainte de acumularea între grupuri. Ponderile stocate, ordinea reducerii între grupuri și etapele de rotunjire BF16 se păstrează. Comparația include costul producătorului noii reprezentări. Controlul micro folosește modulul extras din biblioteca exactă a candidatului. Fiecare caz folosește o captură reală de șase poziții din prima etapă de verificare FFN la 129.024.

| Etapa completă în CUDA Graph, 30 de perechi pe rând | Control | Candidat | Perechi câștigate |
|---|---:|---:|---:|
| CodeAtlas, presiune pe cache | 88,800 µs | 92,896 µs | 0/30 |
| JSON Lines, presiune pe cache | 80,576 µs | 84,640 µs | 0/30 |
| CodeAtlas, cache încălzit prin replay | 71,536 µs | 75,440 µs | 0/30 |
| JSON Lines, cache încălzit prin replay | 68,032 µs | 71,008 µs | 8/30 |

Am verificat ieșirea brută a gate/up, activările, grupurile, maximele și ieșirea down. În modul cu presiune pe cache se citesc 160 MiB înainte de măsurare, în afara cronometrării. Autotuner Micro Developer a verificat ABI-ul, limitele bufferelor și detectarea unei diferențe introduse intenționat. Decizia sa a fost rejected-speed. Într-o colectare separată Nsight Compute pe CodeAtlas, proiecția gate/up a trecut de la 52,160 la 56,416 µs și de la 77,654 la 77,697 MB citiți din DRAM. Pregătirea activărilor a trecut de la 7,680 la 8,192 µs. Cifrele sunt pentru lansările individuale profilate. Autotuner · CodeAtlas · JSON Lines · Contoare control · Contoare candidat

**Decizie.** Oprim această formulă la microtest. Nu există o rulare completă a modelului cu ea și nici o estimare de TPS care să o justifice. Reperul experimental pentru conversația OMP rămâne 271,75 tok/s. Următoarea familie de investigat este atenția globală; pentru ea există capturi cu stări intermediare și referințe exacte.
