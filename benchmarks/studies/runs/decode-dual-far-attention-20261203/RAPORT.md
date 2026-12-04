# Inkling 2 Mini Beta D2 | Atenție globală la 128K pe RTX 5090

În copia experimentală am schimbat ordinea blocurilor de lucru în verificarea DFlash2. Aceleași 128 de felii de chei și valori sunt calculate o singură dată. Primele blocuri din grilă primesc cele 32 de felii recente. Fiecare bloc scrie în poziția logică originală, iar reducerea citește aceleași valori în aceeași ordine. Ponderile și matematica atenției sunt identice.

## Decode pe modelul complet

Două rulări independente pentru fiecare mod și fiecare cerere, cu ordinea inversată la a doua pereche. Toate procesele au pornit la rece. Driverul de test a identificat executabilul și biblioteca CUDA încărcată în fiecare proces. Cifrele sunt mediane ale vitezelor native de decode, fără profiler sau captură de telemetrie.

| Cerere | Tokeni intrare + ieșire | Control | Blocuri recente primele | Câștig | Câștig în fiecare pereche |
|---|---:|---:|---:|---:|---:|
| CodeAtlas, continuare de cod | 129.024 + 2.048 | 383,87 tok/s | 388,63 tok/s | +1,24% | +1,29% / +1,19% |
| JSON Lines | 129.024 + 2.048 | 280,54 tok/s | 287,05 tok/s | +2,32% | +2,25% / +2,39% |
| Cererea originală de chat OMP, xhigh | 121.910 + 9.162 | 271,46 tok/s | 280,32 tok/s | +3,27% | +3,41% / +3,12% |

În conversația OMP, decode a durat 33,747 s în control și 32,680 s cu optimizarea. Viteza include textul generat și raționamentul. CodeAtlas și JSON Lines sunt două continuări distincte, cu raționamentul dezactivat. Toate cele trei cereri termină exact la 131.072 de tokeni, cu un singur stream, zero tokeni citiți din prefix cache, temperatura 1, seed 42, top-p 1, top-k 0, KV FP8, DFlash2 și CUDA Graphs. Aceste trei cereri și cele două repetări delimitează rezultatul.

| Cerere | Prefill control → candidat | Timp până la primul token, control → candidat |
|---|---:|---:|
| CodeAtlas | 12.915 → 12.835 tok/s | 9,991 → 10,053 s |
| JSON Lines | 12.879 → 12.929 tok/s | 10,020 → 9,981 s |
| OMP xhigh | 12.794 → 12.712 tok/s | 9,565 → 9,626 s |

Optimizarea se activează numai la verificarea în decode. Viteza de prefill a variat în ambele direcții. Pragurile de 450 tok/s decode și 16.000 tok/s prefill rămân deschise.

## Paritate și D2

În toate cele 12 rulări cronometrate am verificat lista completă a ID-urilor față de răspunsul arhivat pentru intrarea respectivă. Pe CodeAtlas și JSON Lines a coincis și întregul câmp `choices`. Pe OMP au coincis cei 6.713 octeți de text vizibil, cei 21.356 de octeți de raționament, lista goală de apeluri de unelte și motivul opririi. Contoarele interne D2 au variat deși ieșirea modelului a rămas aceeași. În ambele perechi CodeAtlas, controlul a livrat răspunsul în 346 de runde, candidatul în 352. Datele complete ale fiecărei perechi se găsesc în summary.json.

## Verificarea pe GPU înainte de integrare

Am folosit două capturi reale și independente de șase poziții D2, la pozițiile 130.848 pentru CodeAtlas și 129.024 pentru JSON Lines. Pentru probele cu două până la cinci poziții am extras primele rânduri din aceleași capturi. Etapa cronometrată include atenția și reducerea finală în CUDA Graph. Fiecare grup de măsurare a alternat OFF/ON/ON/OFF și ordinea inversă. Verificarea include ieșirile parțiale FP32, ambele valori ale stării softmax, ieșirea finală BF16 și detectarea unei diferențe introduse intenționat.

Cu kernelul original și schimbând doar ordinea, candidatul a câștigat toate cele 320 de comparații din confirmarea cu lățimi 2–6 și ambele intrări. La lățimea 6, control → candidat a fost 281,46 → 248,67 µs pe CodeAtlas și 276,85 → 225,04 µs pe JSON Lines. Lățimile mai mari sunt acoperite de replayul întregului model. Împărțirea în două lansări distincte a pierdut, iar simplificarea separată a aritmeticii pentru prefixul vechi nu a dat câștig consecvent. Buildul de comparație include numai reordonarea.

## Ce a confirmat profilerul și cât a consumat placa

Două capturi Nsight Systems, separate de testele de viteză, au identificat câte 56 de lansări ale kernelului de atenție globală pe CodeAtlas. Parametrul compilat al kernelului a fost fals la OFF și adevărat la ON. În ferestrele delimitate de șase runde complete de decode, timpul exclusiv al atenției a scăzut de la 2,270 la 1,882 ms pe rundă (−17,10%). Timpul mediu pe lansare în întreaga captură a fost 286,23 → 235,05 µs. Control · Candidat

Pe alte două replayuri OMP, am citit senzorii plăcii la aproximativ 200 ms. Am exclus câte o secundă din fiecare capăt al fazei pentru a evita tranzițiile.

| Mediană OMP | Control | Candidat |
|---|---:|---:|
| Consum în prefill | 575,92 W | 575,76 W |
| Consum în decode | 412,79 W | 420,38 W |
| Utilizare GPU în decode | 99% | 99% |
| Mostre decode cu power cap activ | 0 / 155 | 0 / 150 |
| Mostre prefill cu power cap activ | 38 / 38 | 38 / 38 |

Nu a fost semnalată limitare termică în nicio fază. Cei 7,59 W suplimentari în decode au însoțit scurtarea atenției. Măsurarea nu stabilește că puterea în plus a cauzat accelerarea și nici nu permite calcularea unui număr de tok/s la 575 W. Control · Candidat

## Costul verificării D2

Cu cronometre native activate în două rulări suplimentare, verificarea propunerilor prin modelul principal a ocupat 89,06% din decode pe OMP și 89,51% pe CodeAtlas. Pe OMP, rundele alese de politica D2 cu trei propuneri au durat 12,71 ms median pentru draft și verificare, cu 2,11 tokeni livrați în medie (843 de runde). Cele cu șapte propuneri au durat 14,87 ms, cu 6,18 tokeni livrați (754 de runde). Politica alege lățimea în funcție de intrare, așa că aceste grupuri conțin poziții diferite. Următoarea comparație utilă este să fixăm aceleași poziții și să măsurăm tokenii livrați pe milisecundă la mai multe lățimi. Costul măsurat la fiecare lățime D2

## Microtest separat pentru FFN

Pe cele două capturi reale, gruparea a până la trei poziții pentru același expert reduce grupurile de citire ale gate/up de la 31 la 27 și de la 32 la 27. Am cronometrat întregul graf FFN cu planificarea suplimentară inclusă și 160 MiB de presiune pe cache înaintea fiecărei măsurători. Am verificat pe GPU maparea celor trei poziții, activările brute, maximele, ieșirea DOWN și celelalte buffere de referință.

| Etapă FFN | Perechi | Grupuri de trei | Perechi câștigate |
|---|---:|---:|---:|
| CodeAtlas | 89,488 µs | 89,984 µs | 6/30 |
| JSON Lines | 80,608 µs | 80,608 µs | 11/30 |

Am oprit această variantă după microtest. Economia de grupuri logice nu s-a transferat în timp de execuție. CodeAtlas · JSON Lines

Copia de motor, hashurile și comutatoarele sunt în manifest. Modificările de motor sunt în candidate.patch. Pentru control, variabila `BF_ATTN_RECENT_FIRST` trebuie să lipsească din mediu. Pentru candidat, valoarea ei este `1`, cu celelalte comutatoare identice. Profilul Beta instalat a fost păstrat.

