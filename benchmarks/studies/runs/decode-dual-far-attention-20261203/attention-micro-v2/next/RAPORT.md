# Inkling2 Mini Beta D2 | Atenție globală la 128K

RTX 5090, șase poziții D2. CodeAtlas pornește la poziția 130.848, JSON Lines la 129.024. Cifrele reprezintă timpul unei invocări pentru o singură etapă din verificarea D2. Capturile native sunt aceleași ca în runda precedentă.

| Microtest | CodeAtlas, µs înainte → după | Reducere | JSON Lines, µs înainte → după | Reducere |
|---|---:|---:|---:|---:|
| Format KV existent, atenție + merge | 213.66 → 203.53 | 4.76% | 196.01 → 187.03 | 4.59% |
| KV reordonat, atenție + merge | 213.74 → 188.44 | 11.78% | 196.12 → 194.21 | 0.99% |
| KV reordonat, scriere 6 poziții + atenție + merge | 215.72 → 190.12 | 11.75% | 197.65 → 195.28 | 1.28% |
| KV reordonat, scriere 1 poziție + atenție + merge | 215.56 → 190.27 | 11.67% | 197.89 → 195.22 | 1.27% |
| Kernel și merge originale → KV reordonat, atenție + merge | 280.85 → 188.42 | 32.92% | 276.69 → 194.27 | 29.81% |

Fiecare celulă reunește 96 de perechi din trei procese. Un grup cronometrat conține opt reluări ale aceluiași CUDA Graph, cu măsurători alternate ABBA/BAAB. Procentele sunt medianele diferențelor relative pe perechi. Ultima linie are controlul anterior reordonării KV și folosește propriul set de perechi.

## Ce s-a schimbat

Ruta nativă păstrează reprezentarea KV. Alege kernelul după poziția disponibilă pe host înainte de replay. Pentru o porțiune a ferestrei folosește blocuri vechi fără prefetch software. Spre capătul inelului, două valori FP8 consecutive sunt împachetate doar în memoria partajată a GPU-ului. În zona intermediară unde câștigul a fost incert, selectează kernelul precedent. La integrare, ruta trebuie inclusă în cheia grafului stocat, alături de bucket și de numărul de rânduri. Selecția executată.

A doua rută schimbă ordinea fizică a octeților K/V. Scriitorul cuantizează cu funcția originală și scrie fiecare cod direct în poziția consumată de Tensor Cores. Copierea asincronă bulk aduce câte 64 de chei și valori în memoria partajată. Atenția păstrează ordinea calculelor. Fiecare reprezentare folosește 264 MiB pentru K, V și scalele unui inel al unui strat. Microtestul alocă ambele reprezentări pentru comparație. Kernel · Scriere și verificare.

Un cache existent, convertit separat înainte de microtest, a luat 9.12 ms mediană pe inel. Scrierea directă a noilor poziții se află în graful cronometrat în liniile corespunzătoare. Intrările BF16 ale scriitorului sunt reconstruite din rândurile FP8 și scalele capturate. Am verificat toți cei 276.824.064 de octeți ai inelului după scrierea în ambele formate și după replay.

## Verificări

Pentru KV reordonat, pe alte 17 poziții și ambele seturi de date, toate cele 1.088 de perechi au fost mai rapide. Reducerea mediană per caz a variat de la 0.58% la 11.55%. Probele la poziții mutate folosesc intrări derivate din capturi. După limita datelor KV capturate am completat doar din istoricul valid al aceluiași head. Scrierea + atenția au fost reverificate pe încă șase poziții. Parțialele FP32, starea softmax, ieșirea BF16, codurile KV și scalele verificate coincid octet cu octet. Controlul negativ a detectat modificarea intenționată a unui bit.

În comparația directă între finaliști, rotația brațelor în același executabil a confirmat că ruta cu KV reordonat câștigă pe captura CodeAtlas, iar ruta nativă pe captura JSON Lines. Alegerea depinde de geometria ferestrei. Cele două minime provin din reprezentări distincte de cache.

S-au testat și împărțirea coloanelor între blocuri, copierea cu două buffere, moduri de prefetch, organizarea memoriei partajate, ordinea de lansare, paginarea KV și eliminarea unor operații scalare. Variantele care au schimbat biți sau au pierdut timp au rămas doar în laborator. Profilarea cu timer pe bloc a fost separată de măsurătorile de viteză.

Date, hashuri și comparații directe · Timpii fiecărei perechi · Timestamps pe bloc.

Motorul activ își păstrează hashurile de la începutul seriei. Integrarea și viteza în tok/s pe modelul complet rămân nemăsurate.
