# Домик рядом

Браузерный 3D-тамагочи. Выбери кошку, лису, кролика или сову, ухаживай за питомцем и зарабатывай монеты в игре с мячиком. Вид можно сменить из панели ухода, сохранив прогресс.

[Играть на GitHub Pages](https://void5433.github.io/tamagochi/)

Запусти локальный HTTP-сервер из корня проекта:

```powershell
py -m http.server 8000
```

Открой http://localhost:8000/. Игра использует ES-модули и Three.js 0.170.0 через import map. Для первой загрузки и заполнения PWA-кэша нужен интернет. После активации service worker игру можно открыть офлайн на том же адресе. Прогресс хранится в localStorage под ключом `tamagotchi-v2`. Офлайн-догон учитывает до семи суток за одно отсутствие.

Все модели входят в проект и загружаются автоматически. Клик или тап по питомцу поднимает настроение. В мини-игре нажимай на мяч, пока идёт 15-секундный таймер. Монеты можно потратить на угощения и украшения в магазине.

Кошка, лиса и сова — [Vuena, CC0](https://github.com/Vuena/free-low-poly-animals-cc0). Кролик — Quaternius, Sushi Restaurant Kit, CC0, [копия в Critter Extraction](https://github.com/markhitchk/critter-extraction/tree/73486c508cd9297404eefeeeeb62b801eaa8296c/prerelease/assets/models/third_party). Three.js распространяется по MIT.
