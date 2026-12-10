# Oreo Chess Lab

Oreo Chess Lab — отдельное Android-приложение для изучения шахмат и анализа позиций.

## Возможности
- интерактивная шахматная доска;
- проверка легальности ходов;
- подсказка лучшего хода движком Stockfish;
- импорт FEN и PGN;
- открытие официальной страницы Chess.com Analysis;
- офлайн-анализ после первой установки (движок поставляется в APK).

Приложение не внедряется в Chess.com, не читает активные онлайн-партии и не показывает скрытые подсказки во время рейтинговой игры. Ссылка Chess.com открывается отдельно в браузере.

## Сборка APK
GitHub Actions автоматически собирает debug APK после push в main. Готовый файл публикуется в Releases и как Actions artifact.

## Технологии
- Android WebView / AndroidX WebKit
- Vite
- chess.js 1.4.0 (BSD-2-Clause)
- Stockfish.js 19.0.2 lite single-threaded (GPL-3.0)

Stockfish распространяется под GPL-3.0. См. `THIRD_PARTY_NOTICES.md` и лицензию в `app/src/main/assets/www/licenses/`.

## Сборка локально
Требуются JDK 17, Android SDK 35, Gradle 8.9 и Node.js 22.

```bash
npm install
npm run build
mkdir -p app/src/main/assets/www
cp -R dist/. app/src/main/assets/www/
gradle assembleDebug
```

APK: `app/build/outputs/apk/debug/app-debug.apk`.
