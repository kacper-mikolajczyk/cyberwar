# CYBERWAR: symulator ataku i obrony sieci firmy

Specyfikacja dla Claude Code. Czytaj ją w całości przed każdym etapem.

## O co chodzi

Gra w przeglądarce. Na ekranie jest fikcyjna sieć małej firmy. Atakujący (Red, sterowany przez AI) próbuje dostać się do bazy danych i wynieść z niej dane. Obrońca (Blue) widzi tylko alerty z monitoringu i musi zdecydować, co sprawdzić, co odciąć i co przywrócić z kopii.

Domyślnie gram jako Blue, czyli analityk SOC, przeciwko AI. Można też puścić AI kontra AI i patrzeć. W trybie laboratorium symulacja odpala się setki razy na różnych ziarnach losowości, żeby sprawdzić, czy na przykład segmentacja sieci naprawdę pomaga.

## Zasady, których nie łamiemy

- Wszystko jest fikcyjne i abstrakcyjne. Akcje ataku to tylko zmiany stanu w modelu gry. Żadnych prawdziwych poleceń, exploitów, skanowania ani połączeń sieciowych.
- Bez backendu, bazy danych, logowania, zewnętrznych API i telemetrii. Gra działa offline jako statyczna strona.
- Silnik symulacji (`src/engine/`) nie importuje niczego z Reacta ani z przeglądarki. Da się go testować i uruchamiać z wiersza poleceń.
- Ta sama konfiguracja i to samo ziarno zawsze dają ten sam przebieg (determinizm). Losowość tylko przez własny generator z ziarnem, nigdy `Math.random()`.
- Red nie wie o węzłach, których nie odkrył. Blue nie widzi stanu węzłów, tylko alerty i wyniki własnych dochodzeń.
- Nowa zależność tylko wtedy, gdy oszczędza dużo pracy. Napisz, po co ją dodajesz.
- Interfejs po polsku. Kod, nazwy w kodzie i README po angielsku, prostym językiem.

## Technologia

- Vite, React, TypeScript (strict), Vitest.
- Mapa sieci jako SVG rysowane samodzielnie. React Flow dopiero w edytorze, jeśli naprawdę się przyda.
- Wykresy w laboratorium: proste SVG albo jedna mała biblioteka.
- Długie serie symulacji w Web Workerze, żeby interfejs się nie zacinał.
- Na końcu wdrożenie na Cloudflare Pages jako strona statyczna.

## Model gry

### Sieć

Domyślny scenariusz „Mała firma”:

| Strefa | Węzły |
| --- | --- |
| Internet | punkt startowy Red |
| DMZ | serwer WWW, serwer poczty |
| Biuro | 6 stacji roboczych |
| Serwery | kontroler domeny, serwer plików, baza danych (cel), serwer kopii zapasowych |

Firewall jest zasadą połączeń między strefami, a nie osobnym węzłem do zdobycia. Bez segmentacji biuro widzi wszystkie serwery. Z segmentacją biuro widzi tylko serwer plików i kontroler domeny, a do bazy dostaje się tylko z serwera plików.

Każdy węzeł ma: typ, strefę, podatność (0 do 1), utwardzenie (0 do 1), pokrycie monitoringiem (0 do 1), wartość dla firmy i stan:

- czysty
- dostęp użytkownika
- dostęp administratora
- odizolowany
- w trakcie przywracania

### Tura

Gra idzie w turach (jedna tura to jedna godzina w świecie gry, limit domyślnie 72 tury). W każdej turze:

1. Red wybiera akcje w ramach swoich punktów akcji.
2. Każda akcja Red tworzy zdarzenia z określonym „hałasem”.
3. Monitoring zamienia część zdarzeń w alerty. Dochodzą też fałszywe alarmy.
4. Blue wybiera akcje w ramach budżetu (AI albo gracz).
5. Sprawdzenie warunków końca.

### Akcje Red

Każda akcja ma koszt, hałas, szansę powodzenia i etykietę techniki MITRE ATT&CK (tylko jako opis z linkiem do attack.mitre.org).

| Akcja | Skutek | Technika |
| --- | --- | --- |
| Rekonesans | odkrywa sąsiadów węzła, który Red już ma | T1046 Network Service Discovery |
| Phishing | dostęp użytkownika na losowej stacji w biurze | T1566 Phishing |
| Atak na usługę publiczną | dostęp do serwera w DMZ | T1190 Exploit Public-Facing Application |
| Eskalacja | z użytkownika na administratora | T1068 Exploitation for Privilege Escalation |
| Kradzież haseł | potrzebna do ruchu na serwery | T1003 OS Credential Dumping |
| Ruch boczny | dostęp do sąsiedniego, osiągalnego węzła | T1021 Remote Services |
| Wyniesienie danych | postęp do wygranej, tylko z bazy z dostępem administratora | T1041 Exfiltration Over C2 Channel |

Szansa powodzenia ataku na węzeł: podatność × umiejętność Red × (1 − utwardzenie). Wszystkie wzory i liczby trzymaj w jednym pliku konfiguracji i opisz w `docs/MODEL.md`.

Red AI wybiera akcję według użyteczności: spodziewany zysk dla celu minus koszt i ryzyko wykrycia. Profil Red (ostrożny albo agresywny) zmienia wagi.

### Akcje Blue

| Akcja | Skutek | Koszt |
| --- | --- | --- |
| Zbadaj alert | z pewną szansą potwierdza albo wyklucza przejęcie węzła | 1 |
| Izoluj węzeł | odcina go od sieci, ale firma traci na tym czas pracy | 1 i strata za każdą turę izolacji |
| Załataj | obniża podatność węzła | 2 |
| Reset haseł | unieważnia skradzione hasła w strefie | 2 |
| Przywróć z kopii | czyści węzeł po kilku turach, tylko gdy serwer kopii jest czysty | 3 |

Blue AI ustala priorytet alertu z wartości węzła i pewności alertu.

### Koniec gry i wynik

- Red wygrywa, gdy wyniesie wymaganą ilość danych.
- Blue wygrywa, gdy dotrwa do limitu tur albo usunie Red z sieci (brak przejętych węzłów przez kilka tur).

Wynik to nie tylko wygrana albo przegrana. Pokaż czas do pierwszego wykrycia, czas reakcji, liczbę przejętych węzłów, ilość wyniesionych danych, stratę firmy z powodu izolacji i liczbę fałszywych alarmów. Przy każdej liczbie da się zobaczyć, z czego wynika.

## Etapy

Po każdym etapie zatrzymaj się. Pokaż, co działa, uruchom testy i wklej wynik, wypisz zmienione pliki. Wyjaśnij mi prostym językiem 3 najważniejsze decyzje z tego etapu i zaproponuj jedno małe zadanie, które napiszę sam. Commit dopiero po mojej akceptacji. Nie pisz, że test przeszedł, jeśli go nie uruchomiłeś.

**Etap 0. Szkielet.** Projekt Vite z React i TypeScript, Vitest, skrypty `dev`, `test`, `build`, `sim`. Pusty ekran z tytułem. Plik `docs/MODEL.md` z planem modelu.

**Etap 1. Silnik.** Sieć jako graf, stan świata, generator losowy z ziarnem, tura, akcje Red i Blue, AI obu stron, wykrywanie, warunki końca, dziennik zdarzeń. Polecenie `npm run sim -- --seed 42` wypisuje przebieg i wynik w terminalu. Testy co najmniej: determinizm, Red nie widzi nieodkrytych węzłów, izolacja blokuje ruch boczny, segmentacja zmienia osiągalność, przywracanie wymaga czystego serwera kopii, prawdopodobieństwa mieszczą się w 0 do 1.

**Etap 2. Mapa i oglądanie.** Mapa sieci w SVG ze strefami. Stany węzłów rozróżnione kształtem lub ikoną, nie tylko kolorem. Dziennik zdarzeń, start, pauza, krok, prędkość, ziarno. Przełącznik „widok SOC” (tylko to, co widzi Blue) i „widok pełny” (prawdziwy stan).

**Etap 3. Gram jako Blue.** Kolejka alertów, wybór akcji z budżetem na turę, AI po stronie Red. Ekran końca z wynikiem, osią czasu incydentu i podsumowaniem, które decyzje pomogły.

**Etap 4. Laboratorium.** Porównanie 2 lub 3 konfiguracji (na przykład bez segmentacji, z segmentacją, z segmentacją i lepszym monitoringiem) na N ziarnach w Web Workerze. Odsetek wygranych, średni czas wykrycia, rozkład liczby przejętych węzłów, eksport CSV. Zbalansuj grę tak, żeby w domyślnym scenariuszu przy 500 symulacjach AI kontra AI każda strona wygrywała od 35 do 65% razy. Pokaż mi ten wynik.

**Etap 5. Edytor i publikacja.** Prosty edytor scenariusza (liczba stacji, segmentacja, monitoring w każdej strefie, budżety, profil Red), zapis w localStorage, import i eksport JSON. README po angielsku ze zrzutami ekranu i opisem modelu. Wdrożenie na Cloudflare Pages.

## Wygląd

Ma przypominać konsolę operatora sieci, a nie typowy dashboard SaaS: mapa zajmuje większość ekranu, alerty są obok, bez neonowych poświat, gradientów i ozdobnych kart. Ciemny motyw jest w porządku. Red i Blue mają czytelne kolory, a stany są rozróżnialne także dla osób, które nie rozróżniają kolorów. Ma działać płynnie na laptopie bez osobnej karty graficznej.

## Poprawki zasad (mają pierwszeństwo przed resztą specyfikacji)

- Blue wygrywa przez usunięcie Red dopiero wtedy, gdy Red wcześniej przejął co najmniej jeden węzeł, a potem przez 5 tur nie ma żadnego.
- Firma ma limit straty z powodu węzłów odciętych i przywracanych. Po jego przekroczeniu Blue przegrywa. Baza danych kosztuje najwięcej.
- Z segmentacją DMZ łączy się tylko z serwerem plików, a do serwera kopii dostęp ma tylko kontroler domeny. Pełna tabela połączeń jest w docs/MODEL.md.
- Przywracanie z zainfekowanej kopii zużywa budżet i kończy się niepowodzeniem po kilku turach, a nie natychmiastową odmową.
- Blue ma dodatkową akcję „Podłącz ponownie” (koszt 1). Bez niej izolacja byłaby nieodwracalna.
- Serwera kopii nie da się przywrócić z niego samego.
- README: wyniki laboratorium opisują założenia modelu, a nie skuteczność zabezpieczeń w prawdziwych sieciach.
